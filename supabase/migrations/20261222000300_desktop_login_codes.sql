-- Entrar no aplicativo pelo navegador: código de uso único, que a Edge Function `desktop-login` troca por uma sessão nova.
-- O código nasce de um clique de quem está logado (create_desktop_login_code, com sessão viva) e vale 60 s. Só o hash
-- é guardado, junto da conta, da sessão de origem, do desafio PKCE (S256) e de uma marca da senha do momento.
-- Aditiva. Para desligar: `revoke execute on function public.create_desktop_login_code(text) from authenticated;`.

create table public.desktop_login_codes (
  code_hash       bytea primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  session_id      uuid not null,
  challenge       text not null,
  password_mark   bytea not null,
  failed_attempts smallint not null default 0,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  used_at         timestamptz
);
create index desktop_login_codes_user_idx on public.desktop_login_codes (user_id, created_at);
create index desktop_login_codes_created_idx on public.desktop_login_codes (created_at);

-- Tentativas de troca que falharam, por IP (guardado como hash), em janelas fixas de 10 min.
create table public.desktop_login_attempts (
  bucket       bytea not null,
  window_start timestamptz not null,
  attempts     integer not null default 1,
  primary key (bucket, window_start)
);

-- Ninguém lê nem grava direto: só as duas funções abaixo (security definer).
alter table public.desktop_login_codes enable row level security;
alter table public.desktop_login_attempts enable row level security;
revoke all on table public.desktop_login_codes, public.desktop_login_attempts from public, anon, authenticated, service_role;

-- No máximo 10 códigos por conta a cada 10 min.
create function public.create_desktop_login_code(p_challenge text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_sid    text := auth.jwt() ->> 'session_id';
  v_mark   bytea;
  v_code   text;
  v_oldest timestamptz;
  v_count  integer;
begin
  -- Fora: sem sessão, anônimo e token emitido para cliente OAuth.
  if v_uid is null or v_sid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
     or auth.jwt() ->> 'client_id' is not null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_challenge is null or p_challenge !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid_challenge' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('desktop_login:' || v_uid::text, 0));
  -- O JWT continua válido até expirar mesmo depois de sair ou trocar a senha: a sessão precisa existir no Auth.
  if not exists (select 1 from auth.sessions s
                  where s.id = v_sid::uuid and s.user_id = v_uid and (s.not_after is null or s.not_after > now())) then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select sha256(convert_to(coalesce(u.encrypted_password, ''), 'UTF8')) into v_mark
    from auth.users u
   where u.id = v_uid and u.email is not null and u.email_confirmed_at is not null and u.deleted_at is null
     and (u.banned_until is null or u.banned_until <= now());
  if not found then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.desktop_login_codes where created_at <= now() - interval '10 minutes';
  select count(*), min(created_at) into v_count, v_oldest from public.desktop_login_codes where user_id = v_uid;
  if v_count >= 10 then
    return jsonb_build_object('status', 'rate_limited',
      'retry_after', greatest(1, ceil(extract(epoch from v_oldest + interval '10 minutes' - now()))::integer));
  end if;

  -- 32 bytes aleatórios em base64url (43 caracteres).
  v_code := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  insert into public.desktop_login_codes (code_hash, user_id, session_id, challenge, password_mark, expires_at)
  values (sha256(convert_to(v_code, 'UTF8')), v_uid, v_sid::uuid, p_challenge, v_mark, now() + interval '60 seconds');

  return jsonb_build_object('status', 'ok', 'code', v_code);
end;
$$;

-- Só a Edge Function chama (service_role). Consome o código num único UPDATE: de duas trocas ao mesmo tempo, uma ganha.
-- Limite de falhas em 10 min: 600 por IP que a plataforma vê (quem chama a função) e 20 por usuário final repassado
-- pelo site. O segundo balde inclui o primeiro IP, para quem chama a função direto não bloquear o IP de outra pessoa.
create function public.redeem_desktop_login_code(p_code text, p_verifier text, p_platform_ip text, p_client_ip text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_window    timestamptz := to_timestamp(floor(extract(epoch from now()) / 600) * 600);
  v_platform  bytea := sha256(convert_to('platform:' || coalesce(p_platform_ip, 'unknown'), 'UTF8'));
  v_client    bytea := sha256(convert_to('client:' || coalesce(p_platform_ip, 'unknown') || '|' || p_client_ip, 'UTF8'));
  v_hash      bytea;
  v_challenge text;
  v_uid       uuid;
  v_email     text;
begin
  delete from public.desktop_login_attempts where window_start < v_window;
  if exists (select 1 from public.desktop_login_attempts a
              where a.window_start = v_window
                and ((a.bucket = v_platform and a.attempts >= 600) or (a.bucket = v_client and a.attempts >= 20))) then
    return jsonb_build_object('status', 'rate_limited',
      'retry_after', greatest(1, ceil(extract(epoch from v_window + interval '10 minutes' - now()))::integer));
  end if;

  if p_code ~ '^[A-Za-z0-9_-]{43}$' and p_verifier ~ '^[A-Za-z0-9._~-]{43,128}$' then
    v_hash := sha256(convert_to(p_code, 'UTF8'));
    v_challenge := rtrim(translate(encode(sha256(convert_to(p_verifier, 'UTF8')), 'base64'), '+/', '-_'), '=');

    update public.desktop_login_codes c set used_at = now()
      from auth.users u
     where c.code_hash = v_hash and c.used_at is null and c.expires_at > now() and c.failed_attempts < 5
       and c.challenge = v_challenge
       and u.id = c.user_id and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
       and sha256(convert_to(coalesce(u.encrypted_password, ''), 'UTF8')) = c.password_mark
       and exists (select 1 from auth.sessions s
                    where s.id = c.session_id and s.user_id = c.user_id and (s.not_after is null or s.not_after > now()))
    returning c.user_id, u.email into v_uid, v_email;
    if found then
      return jsonb_build_object('status', 'ok', 'user_id', v_uid, 'email', v_email);
    end if;

    -- Verificador errado não consome o código, mas depois de 5 ele morre.
    update public.desktop_login_codes set failed_attempts = failed_attempts + 1
     where code_hash = v_hash and used_at is null and challenge <> v_challenge and failed_attempts < 5;
  end if;

  insert into public.desktop_login_attempts as a (bucket, window_start)
  select b, v_window from unnest(array[v_platform, v_client]) as b where b is not null
  on conflict (bucket, window_start) do update set attempts = a.attempts + 1;

  return jsonb_build_object('status', 'invalid_code');
end;
$$;

revoke execute on function public.create_desktop_login_code(text) from public, anon, authenticated, service_role;
revoke execute on function public.redeem_desktop_login_code(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.create_desktop_login_code(text) to authenticated;
grant execute on function public.redeem_desktop_login_code(text, text, text, text) to service_role;
