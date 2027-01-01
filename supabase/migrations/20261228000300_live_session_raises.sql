-- Sessão encerrada com token ainda válido: a política `live_session` passa a responder erro 28000 em vez de 0 linhas,
-- para o site não confundir com "não existe" e jogar fora o que a pessoa não salvou. Entra junto da 20261228000200.
-- O Postgres só avalia a política quando alguma linha chega ao filtro: conta sem linhas continua recebendo vazio.
-- Volta: `alter policy` das mesmas tabelas para `(select public.session_alive())` e `drop function`.

-- As funções `require_live_session` e `session_alive` não mudam; esta só as torna utilizáveis dentro de uma política.
create function public.assert_live_session() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_live_session();
  return true;
end;
$$;
revoke all on function public.assert_live_session() from public, anon, authenticated, service_role;
grant execute on function public.assert_live_session() to authenticated;

-- Continuam restritivas e só para `authenticated`. O `select` em volta faz a função rodar uma vez por consulta.
do $$
declare t regclass;
begin
  for t in select polrelid::regclass from pg_policy where polname = 'live_session' loop
    execute format(
      'alter policy live_session on %s using ((select public.assert_live_session())) '
      'with check ((select public.assert_live_session()))', t);
  end loop;
end $$;
