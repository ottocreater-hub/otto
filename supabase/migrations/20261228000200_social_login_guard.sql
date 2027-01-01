-- Entrar com Google e GitHub (leva D): só o banco. Precisa estar em produção ANTES de ligar qualquer provedor no painel.
-- 1. Trava em auth.identities: um login social só se junta a uma conta quando prova que a pessoa é dona do e-mail.
-- 2. Ao juntar uma conta com senha, derruba senha, sessões e chaves antigas, e marca o aviso.
-- 3. Token de sessão encerrada deixa de ler e de gravar na hora (política restritiva e funções).
-- Aditiva. Desligar os provedores no painel vem antes de qualquer retirada: a trava nunca sai com o provedor ligado.

alter table public.profiles
  add column access_reset_at timestamptz,
  add column access_reset_provider text check (access_reset_provider in ('google', 'github'));
-- Sem grant de update: authenticated só atualiza display_name.

-- Quando houve corte. Separada da marca do aviso, que a pessoa apaga; só o banco lê e grava.
create table public.access_cuts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cut_at  timestamptz not null
);
alter table public.access_cuts enable row level security;
revoke all on table public.access_cuts from public, anon, authenticated, service_role;

-- ===== 1. sessão viva =====

-- O JWT continua válido até expirar mesmo depois de a sessão acabar; aqui quem manda é a linha em auth.sessions.
create function public.session_alive() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
     where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid()
       and (s.not_after is null or s.not_after > now()))
$$;
revoke all on function public.session_alive() from public, anon, authenticated, service_role;
grant execute on function public.session_alive() to authenticated;

-- Para as funções que rodam com permissão de dono (não passam pela RLS).
create function public.require_live_session() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.session_alive() then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
end;
$$;
revoke all on function public.require_live_session() from public, anon, authenticated, service_role;

-- Restritiva: soma-se às políticas de dono. `(select ...)` roda uma vez por consulta, não por linha.
do $$
declare t text;
begin
  foreach t in array array[
    'public.profiles', 'public.content_cards', 'public.content_series', 'public.script_templates',
    'public.card_images', 'public.card_image_cleanup', 'public.api_tokens', 'public.projects', 'public.scans',
    'public.test_cases', 'public.findings', 'public.scan_artifacts', 'storage.objects'
  ] loop
    execute format(
      'create policy live_session on %s as restrictive for all to authenticated '
      'using ((select public.session_alive())) with check ((select public.session_alive()))', t);
  end loop;
end $$;

-- ===== 2. trava do login social =====

-- Prova ATUAL do e-mail: Gmail verificado, ou conta de empresa do Google (`hd`). Nos outros casos, "verificado" diz
-- que a pessoa controlou o endereço um dia, não que controla hoje.
create function public.social_identity_proof(p_provider text, p_data jsonb, p_email text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((p_data ->> 'email_verified') = 'true', false)
     and coalesce(lower(p_data ->> 'email') = p_email, false)
     and coalesce(p_email ~ '@(gmail|googlemail)\.com$'
                  or (p_provider = 'google' and coalesce(p_data #>> '{custom_claims,hd}', '') <> ''), false)
$$;
revoke all on function public.social_identity_proof(text, jsonb, text) from public, anon, authenticated, service_role;

-- Roda na transação do login: se recusar, nada é criado nem alterado. Nenhum e-mail vai para a mensagem de erro.
create function public.guard_social_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email  text := lower(new.identity_data ->> 'email');
  v_mail   text;
  v_pass   boolean;
  v_social integer;
  v_clean  boolean;
begin
  if new.provider in ('email', 'phone') then
    return new;
  end if;
  if new.provider not in ('google', 'github') then
    raise exception 'social_refused' using errcode = 'PT403';
  end if;

  -- `no key update`: põe em fila os logins da mesma conta sem travar quem só referencia a linha.
  select lower(u.email), coalesce(u.encrypted_password, '') <> '' into v_mail, v_pass
    from auth.users u where u.id = new.user_id for no key update;

  if v_email is null or v_mail is distinct from v_email
     or (new.identity_data ->> 'email_verified') is distinct from 'true' then
    raise exception 'social_refused' using errcode = 'PT403';
  end if;

  -- conta que está nascendo agora
  if not v_pass
     and not exists (select 1 from auth.identities i where i.user_id = new.user_id)
     and not exists (select 1 from auth.sessions s where s.user_id = new.user_id) then
    return new;
  end if;

  select count(*), coalesce(bool_and(public.social_identity_proof(i.provider, i.identity_data, v_email)), true)
    into v_social, v_clean
    from auth.identities i where i.user_id = new.user_id and i.provider not in ('email', 'phone');

  if not public.social_identity_proof(new.provider, new.identity_data, v_email) or not v_clean then
    raise exception 'social_refused' using errcode = 'PT403';
  end if;
  if v_social > 0 then
    return new; -- a dona do e-mail já estava provada: junta sem cortar
  end if;

  -- corta tudo o que era antigo
  update auth.users
     set encrypted_password = null, phone = null, phone_change = '', phone_change_token = '',
         email_change = '', email_change_token_new = '', email_change_token_current = '',
         confirmation_token = '', recovery_token = '', reauthentication_token = ''
   where id = new.user_id;
  delete from auth.sessions where user_id = new.user_id; -- os refresh tokens caem junto
  delete from auth.refresh_tokens where user_id = new.user_id::text;
  delete from auth.flow_state where user_id = new.user_id or linking_target_id = new.user_id;
  delete from auth.one_time_tokens where user_id = new.user_id;
  delete from auth.mfa_factors where user_id = new.user_id;
  delete from auth.mfa_recovery_code_sets where user_id = new.user_id;
  delete from auth.webauthn_challenges where user_id = new.user_id;
  delete from auth.webauthn_credentials where user_id = new.user_id;
  delete from auth.oauth_authorizations where user_id = new.user_id;
  delete from auth.oauth_consents where user_id = new.user_id;
  delete from auth.identities where user_id = new.user_id;

  -- as chaves do conector já caíram com a senha (gatilho); aqui cobre a conta que não tinha senha
  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || new.user_id::text, 0));
  update public.api_tokens set revoked_at = now() where user_id = new.user_id and revoked_at is null;
  delete from public.desktop_login_codes where user_id = new.user_id;

  insert into public.access_cuts (user_id, cut_at) values (new.user_id, clock_timestamp())
    on conflict (user_id) do update set cut_at = excluded.cut_at;

  if v_pass then
    update public.profiles set access_reset_at = now(), access_reset_provider = new.provider where id = new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_social_identity() from public, anon, authenticated, service_role;

create trigger guard_social_identity
  before insert on auth.identities
  for each row execute function public.guard_social_identity();

-- ===== pedidos do estranho que já estavam em andamento =====
-- O Auth confere a sessão ANTES de gravar. Um pedido que passou dessa conferência antes do corte (ou que ficou parado
-- no meio de propósito) gravaria depois dele: senha nova, troca de e-mail, segundo fator. Nas 24 h seguintes ao corte:
--  - senha: só vale se, ao fim da transação, a conta ainda tiver uma sessão. O Auth encerra as outras sessões junto
--    com a troca, então o pedido do estranho (cuja sessão já morreu) fica sem nenhuma; o da dona mantém a dela.
--  - e-mail, telefone, segundo fator, chave de acesso e autorização a aplicativo: recusados (não há tela para eles).

-- Trava a conta antes de ler: quem chega durante o corte espera ele terminar.
create function public.recently_cut(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users u where u.id = p_user for no key update;
  return exists (select 1 from public.access_cuts c
                  where c.user_id = p_user and c.cut_at > clock_timestamp() - interval '24 hours');
end;
$$;
revoke all on function public.recently_cut(uuid) from public, anon, authenticated, service_role;

create function public.require_session_after_cut() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.recently_cut(new.id)
     and not exists (select 1 from auth.sessions s
                      where s.user_id = new.id and (s.not_after is null or s.not_after > now())) then
    raise exception 'access_was_reset' using errcode = 'PT403';
  end if;
  return null;
end;
$$;
revoke all on function public.require_session_after_cut() from public, anon, authenticated, service_role;

create constraint trigger require_session_after_cut
  after update of encrypted_password on auth.users
  deferrable initially deferred
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password and coalesce(new.encrypted_password, '') <> '')
  execute function public.require_session_after_cut();

create function public.refuse_contact_change_after_cut() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.recently_cut(new.id) then
    raise exception 'access_was_reset' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
revoke all on function public.refuse_contact_change_after_cut() from public, anon, authenticated, service_role;

create trigger refuse_contact_change_after_cut
  before update of email, email_change, phone, phone_change on auth.users
  for each row
  when (old.email is distinct from new.email
        or (old.email_change is distinct from new.email_change and coalesce(new.email_change, '') <> '')
        or (old.phone is distinct from new.phone and coalesce(new.phone, '') <> '')
        or (old.phone_change is distinct from new.phone_change and coalesce(new.phone_change, '') <> ''))
  execute function public.refuse_contact_change_after_cut();

create function public.refuse_credential_after_cut() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.recently_cut(new.user_id) then
    raise exception 'access_was_reset' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
revoke all on function public.refuse_credential_after_cut() from public, anon, authenticated, service_role;

create trigger refuse_credential_after_cut before insert on auth.mfa_factors
  for each row execute function public.refuse_credential_after_cut();
create trigger refuse_credential_after_cut before insert on auth.webauthn_credentials
  for each row execute function public.refuse_credential_after_cut();
create trigger refuse_credential_after_cut before insert on auth.oauth_consents
  for each row execute function public.refuse_credential_after_cut();

-- ===== 3. o que o site pergunta =====

create function public.account_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  perform public.require_live_session();
  return jsonb_build_object(
    'has_password', (select coalesce(u.encrypted_password, '') <> '' from auth.users u where u.id = v_uid),
    'claude_connected', exists (select 1 from public.api_tokens t
                                 where t.user_id = v_uid and t.revoked_at is null and t.last_used_at is not null),
    -- o corte grava access_reset_at e revoked_at na mesma transação, com o mesmo now()
    'reset', (select jsonb_build_object(
                'at', p.access_reset_at,
                'provider', p.access_reset_provider,
                'claude', exists (select 1 from public.api_tokens t
                                   where t.user_id = v_uid and t.revoked_at = p.access_reset_at
                                     and t.last_used_at is not null))
              from public.profiles p where p.id = v_uid and p.access_reset_at is not null));
end;
$$;
revoke all on function public.account_access() from public, anon, authenticated, service_role;
grant execute on function public.account_access() to authenticated;

create function public.dismiss_access_reset() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_live_session();
  update public.profiles set access_reset_at = null, access_reset_provider = null
   where id = auth.uid() and access_reset_at is not null;
end;
$$;
revoke all on function public.dismiss_access_reset() from public, anon, authenticated, service_role;
grant execute on function public.dismiss_access_reset() to authenticated;

-- ===== 4. funções abertas ao site que rodam com permissão de dono: agora exigem sessão viva =====
-- (os privilégios são mantidos pelo `create or replace`)

CREATE OR REPLACE FUNCTION public.card_images_usage()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  return jsonb_build_object('used_bytes', public.card_images_real_bytes(v_uid), 'limit_bytes', 524288000);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.confirm_card_image(p_id uuid)
 RETURNS card_images
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := auth.uid();
  v_img   public.card_images;
  v_o     jsonb;
  v_t     jsonb;
  v_size  bigint;
  v_tsize bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));

  select * into v_img from public.card_images where id = p_id and user_id = v_uid and status = 'pending';
  if v_img.id is null then
    raise exception 'invalid_image' using errcode = '22023';
  end if;

  select o.metadata into v_o from storage.objects o where o.bucket_id = 'card-images' and o.name = v_img.storage_path;
  select o.metadata into v_t from storage.objects o where o.bucket_id = 'card-images' and o.name = v_img.thumb_path;
  if v_o is null or v_t is null then
    raise exception 'invalid_image' using errcode = '22023';
  end if;
  v_size  := case when v_o ->> 'size' ~ '^\d{1,12}$' then (v_o ->> 'size')::bigint end;
  v_tsize := case when v_t ->> 'size' ~ '^\d{1,12}$' then (v_t ->> 'size')::bigint end;
  if v_size is null or v_size not between 1 and 10485760
     or v_o ->> 'mimetype' is distinct from v_img.mime_type
     or v_t ->> 'mimetype' is distinct from 'image/webp'
     or v_tsize is null or v_tsize not between 1 and 1048576 then
    raise exception 'invalid_image' using errcode = '22023';
  end if;
  if public.card_images_real_bytes(v_uid) > 524288000 then
    raise exception 'storage_quota_reached' using errcode = 'P0001';
  end if;

  -- grava o tamanho REAL; a 1ª imagem pronta do cartão vira a capa
  update public.card_images i
     set status = 'ready',
         size_bytes = v_size,
         position = extract(epoch from clock_timestamp()),
         is_cover = not exists (select 1 from public.card_images c where c.card_id = i.card_id and c.is_cover)
   where i.id = v_img.id
  returning i.* into v_img;
  return v_img;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.delete_card_image(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := auth.uid();
  v_card  uuid;
  v_cover boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));
  delete from public.card_images where id = p_id and user_id = v_uid
  returning card_id, is_cover into v_card, v_cover;
  if v_card is null then
    return false;
  end if;
  if v_cover then
    update public.card_images set is_cover = true
     where id = (select id from public.card_images
                  where card_id = v_card and status = 'ready' order by created_at, id limit 1);
  end if;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.request_scan(p_project_id uuid, p_locale text DEFAULT 'en'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_locale  text := coalesce(p_locale, 'en');
  v_url     text;
  v_id      uuid;
  v_counted integer;
  v_total   integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();

  if v_locale not in ('en','es','pt-BR') then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;

  select p.base_url into v_url
  from public.projects p
  where p.id = p_project_id and p.user_id = v_uid;
  if v_url is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  select count(*),
         count(*) filter (where not u.dino_fault)
    into v_total, v_counted
  from public.scan_usage u
  where u.user_id = v_uid and u.created_at > now() - interval '24 hours';

  if v_total >= 30 or v_counted >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config, locale)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')), v_locale)
    returning id into v_id;  -- o trigger grava a linha em scan_usage na mesma transação
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reserve_card_image(p_card_id uuid, p_mime text, p_size bigint, p_name text, p_width integer, p_height integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := gen_random_uuid();
  v_name    text;
  v_ext     text;
  v_base    text;
  v_pending bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  if not exists (select 1 from public.content_cards where id = p_card_id and user_id = v_uid) then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;

  v_ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
                       when 'image/webp' then 'webp' when 'image/gif' then 'gif' end;
  if v_ext is null or p_size is null or p_size not between 1 and 10485760
     or p_width is null or p_width not between 1 and 100000
     or p_height is null or p_height not between 1 and 100000 then
    raise exception 'invalid_image' using errcode = '22023';
  end if;

  -- nome só para exibir: sem barras, sem controle (inclui direção de texto invertida), até 120
  v_name := btrim(regexp_replace(coalesce(p_name, ''),
                                 '[[:cntrl:]/\\‎‏‪-‮⁦-⁩]+', '', 'g'));
  v_name := left(v_name, 120);
  if v_name = '' then v_name := 'image'; end if;

  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));

  -- reservas que ninguém concluiu em 15 min saem (o trigger põe os arquivos, se houver, na fila)
  delete from public.card_images
   where user_id = v_uid and status = 'pending' and created_at < now() - interval '15 minutes';
  delete from public.card_image_reserve_log where user_id = v_uid and created_at < now() - interval '1 day';

  if (select count(*) from public.card_images where card_id = p_card_id) >= 10 then
    raise exception 'image_limit_reached' using errcode = 'P0001';
  end if;

  -- reservas ainda sem arquivo contam pelo tamanho declarado; as com arquivo já estão nos bytes reais
  select coalesce(sum(i.size_bytes), 0) into v_pending
    from public.card_images i
   where i.user_id = v_uid and i.status = 'pending'
     and not exists (select 1 from storage.objects o
                      where o.bucket_id = 'card-images' and o.name = i.storage_path);
  if public.card_images_real_bytes(v_uid) + v_pending + p_size > 524288000 then
    raise exception 'storage_quota_reached' using errcode = 'P0001';
  end if;

  if (select count(*) from public.card_image_reserve_log
       where user_id = v_uid and created_at > now() - interval '1 hour') >= 200 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.card_image_reserve_log (user_id) values (v_uid);

  v_base := v_uid::text || '/' || p_card_id::text || '/' || v_id::text;
  insert into public.card_images (id, user_id, card_id, storage_path, thumb_path, name, mime_type, size_bytes,
                                  width, height)
  values (v_id, v_uid, p_card_id, v_base || '.' || v_ext, v_base || '.thumb.webp', v_name, p_mime, p_size,
          p_width, p_height);

  return jsonb_build_object('id', v_id, 'storage_path', v_base || '.' || v_ext,
                            'thumb_path', v_base || '.thumb.webp');
end;
$function$
;

CREATE OR REPLACE FUNCTION public.revoke_api_token(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_ok  boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  update public.api_tokens set revoked_at = now()
   where id = p_id and user_id = v_uid and revoked_at is null
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_card_cover(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid  uuid := auth.uid();
  v_card uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));
  select card_id into v_card from public.card_images where id = p_id and user_id = v_uid and status = 'ready';
  if v_card is null then
    return false;
  end if;
  update public.card_images set is_cover = false where card_id = v_card and is_cover and id <> p_id;
  update public.card_images set is_cover = true where id = p_id;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.cancel_scan(p_scan_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.require_live_session();
  update public.scans s
     set cancel_requested_at = coalesce(s.cancel_requested_at, now()),
         status      = case when s.status = 'queued' then 'cancelled'::public.scan_status else s.status end,
         finished_at = case when s.status = 'queued' then now() else s.finished_at end
   where s.id = p_scan_id
     and s.user_id = auth.uid()
     and s.status in ('queued','validating','running','analyzing');
  if not found then
    raise exception 'scan_not_cancellable' using errcode = 'P0001';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.card_image_upload_allowed(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.card_images i
     where i.user_id = (select auth.uid()) and i.status = 'pending' and public.session_alive()
       and (i.storage_path = p_name or i.thumb_path = p_name))
$function$
;

create or replace function public.create_api_token(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(p_name);
  v_token text;
  v_id    uuid;
  v_at    timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || v_uid::text, 0));
  -- Depois do lock: se a senha acabou de ser trocada em outra sessão, esta já não existe mais.
  perform public.require_live_session();
  if (select count(*) from public.api_tokens where user_id = v_uid and revoked_at is null) >= 10 then
    raise exception 'token_limit_reached' using errcode = 'P0001';
  end if;

  v_token := 'dino_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_tokens (user_id, name, token_hash, prefix)
  values (v_uid, v_name, sha256(convert_to(v_token, 'UTF8')), left(v_token, 13))
  returning id, created_at into v_id, v_at;

  return jsonb_build_object('id', v_id, 'name', v_name, 'prefix', left(v_token, 13),
                            'created_at', v_at, 'token', v_token);
end;
$$;
