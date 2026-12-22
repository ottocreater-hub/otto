-- Trocar a senha revoga os tokens do conector. Sem isso, quem criou um token numa conta que não era sua (cadastro com
-- o e-mail da vítima) continuava lendo os cartões depois de a vítima recuperar a senha.
-- Vale para qualquer troca (recuperação, tela logada, admin): o gatilho olha a coluna, não o caminho.
create function public.revoke_api_tokens_on_password_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Mesmo lock do create_api_token: um token pedido ao mesmo tempo sai antes (e é revogado aqui) ou depois da troca.
  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || new.id::text, 0));
  update public.api_tokens set revoked_at = now()
   where user_id = new.id and revoked_at is null;
  return null;
end;
$$;
revoke all on function public.revoke_api_tokens_on_password_change() from public, anon, authenticated, service_role;

create trigger api_tokens_revoke_on_password_change
  after update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.revoke_api_tokens_on_password_change();
