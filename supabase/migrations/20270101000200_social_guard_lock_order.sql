-- Trava do login social: acaba com o impasse entre a entrada com Google ou GitHub e a renovação de sessão da mesma conta.
-- Só muda a ordem das travas em `guard_social_identity`; as regras (prova do e-mail, corte) são as da 20261228000200.
-- Renovar no Auth trava a sessão e depois a conta; a trava travava a conta e depois apagava as sessões. Quem sabia a
-- senha antiga e renovava sem parar fazia o banco derrubar a entrada da dona (ou o próprio pedido) por `deadlock`.
-- O `create or replace` mantém o gatilho e os privilégios. Volta: recriar a função com o corpo da 20261228000200.

create or replace function public.guard_social_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email  text := lower(new.identity_data ->> 'email');
  v_mail   text;
  v_pass   boolean;
  v_social integer;
  v_clean  boolean;
  v_try    integer := 0;
begin
  if new.provider in ('email', 'phone') then
    return new;
  end if;
  if new.provider not in ('google', 'github') then
    raise exception 'social_refused' using errcode = 'PT403';
  end if;

  -- Ordem das travas: sessões e só depois a conta, a mesma do Auth ao renovar uma sessão (a contrária dava impasse).
  -- Senha nova e login com senha travam a conta primeiro. Por isso, o que falhar aqui desfaz o bloco, solta o que ele
  -- travou e tenta de novo, sem nunca esperar por uma sessão com a conta na mão.
  loop
    begin
      perform 1 from auth.sessions s where s.user_id = new.user_id order by s.id for update;
      -- `no key update`: põe em fila os logins da mesma conta sem travar quem só referencia a linha.
      select lower(u.email), coalesce(u.encrypted_password, '') <> '' into v_mail, v_pass
        from auth.users u where u.id = new.user_id for no key update;
      -- sessões nascidas enquanto a conta não estava travada
      perform 1 from auth.sessions s where s.user_id = new.user_id order by s.id for update nowait;
      exit;
    exception when lock_not_available or deadlock_detected then
      v_try := v_try + 1;
      if v_try >= 5 then
        raise; -- recusa a entrada, como antes: nada é criado nem alterado
      end if;
    end;
  end loop;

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
