-- Login do aplicativo pelo navegador: entre o consumo do código e o nascimento da sessão nova, a senha pode ser trocada
-- (ou a sessão que autorizou, encerrada). A Edge Function `desktop-login` chama esta função DEPOIS de criar a sessão e,
-- se a resposta não for `true`, encerra a sessão e não devolve os tokens. Aditiva.

create function public.confirm_desktop_login_code(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid;
  v_sid  uuid;
  v_mark bytea;
begin
  select c.user_id, c.session_id, c.password_mark into v_uid, v_sid, v_mark
    from public.desktop_login_codes c
   where c.code_hash = sha256(convert_to(p_code, 'UTF8')) and c.used_at > now() - interval '2 minutes';
  if not found then
    return false;
  end if;

  -- `for share` trava a conta: uma troca de senha ainda não confirmada termina antes desta leitura, e uma que comece
  -- depois só roda quando a sessão nova já existe (e o Auth a encerra junto com as outras).
  perform 1 from auth.users u
    where u.id = v_uid and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
      and sha256(convert_to(coalesce(u.encrypted_password, ''), 'UTF8')) = v_mark
      for share;
  if not found then
    return false;
  end if;

  return exists (select 1 from auth.sessions s
                  where s.id = v_sid and s.user_id = v_uid and (s.not_after is null or s.not_after > now()));
end;
$$;

revoke execute on function public.confirm_desktop_login_code(text) from public, anon, authenticated, service_role;
grant execute on function public.confirm_desktop_login_code(text) to service_role;
