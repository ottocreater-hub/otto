-- B1.5 (Júlia): beta fechado, lista de e-mails permitidos e gancho before_user_created (plano 7.12).
-- Não supõe banco vazio (o seed já tem o domínio example.test): usa e-mails e domínios próprios. Rodar: pnpm db:test
begin;
select plan(34);

-- Linhas de teste (somem no rollback).
insert into public.beta_allowlist (email, note) values ('ana.b15@b15-allow.test', 'teste B1.5');
insert into public.beta_allowlist (domain, note) values ('b15-dom.test', 'teste B1.5');

create function pg_temp.hook(p_email text) returns jsonb language sql as $$
  select public.before_user_created_hook(jsonb_build_object('user', jsonb_build_object('email', p_email)))
$$;
create function pg_temp.refused(p_email text) returns text language sql as $$
  select pg_temp.hook(p_email) -> 'error' ->> 'message'
$$;

-- Estrutura e privilégios
select ok((select relrowsecurity from pg_class where oid = 'public.beta_allowlist'::regclass), 'beta_allowlist tem RLS ligado');
select ok(not has_table_privilege('anon', 'public.beta_allowlist', 'select,insert,update,delete'), 'anon sem acesso à tabela');
select ok(not has_table_privilege('authenticated', 'public.beta_allowlist', 'select,insert,update,delete'), 'authenticated sem acesso à tabela');
select ok(not has_table_privilege('service_role', 'public.beta_allowlist', 'select,insert,update,delete'), 'service_role sem acesso à tabela');
select ok(not has_function_privilege('anon', 'public.before_user_created_hook(jsonb)', 'execute'), 'anon não executa o gancho');
select ok(not has_function_privilege('authenticated', 'public.before_user_created_hook(jsonb)', 'execute'), 'authenticated não executa o gancho');
select ok(not has_function_privilege('service_role', 'public.before_user_created_hook(jsonb)', 'execute'), 'service_role não executa o gancho');
select ok(has_function_privilege('supabase_auth_admin', 'public.before_user_created_hook(jsonb)', 'execute') and has_schema_privilege('supabase_auth_admin', 'public', 'usage'), 'supabase_auth_admin executa o gancho e usa o schema public');
select ok((select prosecdef from pg_proc where oid = 'public.before_user_created_hook(jsonb)'::regprocedure), 'gancho é security definer');
select ok((select 'search_path=""' = any (proconfig) from pg_proc where oid = 'public.before_user_created_hook(jsonb)'::regprocedure), 'gancho tem search_path vazio');

-- Checks da tabela
select throws_ok($$insert into public.beta_allowlist (email, domain) values ('x@b15-x.test', 'b15-x.test')$$, '23514', null, 'email e domain juntos: recusado');
select throws_ok($$insert into public.beta_allowlist (note) values ('vazio')$$, '23514', null, 'nem email nem domain: recusado');
select throws_ok($$insert into public.beta_allowlist (email) values ('Maiuscula@b15-x.test')$$, '23514', null, 'email com maiúscula: recusado');
select throws_ok($$insert into public.beta_allowlist (email) values (' espaco@b15-x.test ')$$, '23514', null, 'email com espaços nas pontas: recusado');
select throws_ok($$insert into public.beta_allowlist (domain) values ('@b15-x.test')$$, '23514', null, 'domain com @: recusado');
select throws_ok($$insert into public.beta_allowlist (domain) values ('B15-X.test')$$, '23514', null, 'domain com maiúscula: recusado');
select throws_ok($$insert into public.beta_allowlist (email) values ('ana.b15@b15-allow.test')$$, '23505', null, 'email duplicado: recusado');

-- Comportamento do gancho
select is(pg_temp.hook('ana.b15@b15-allow.test'), '{}'::jsonb, 'e-mail da lista passa e devolve {}');
select is(pg_temp.hook('  Ana.B15@B15-Allow.TEST '), '{}'::jsonb, 'e-mail da lista passa com maiúsculas e espaços');
select is(pg_temp.hook('qualquer@b15-dom.test'), '{}'::jsonb, 'domínio da lista passa');
select is(pg_temp.hook('Alguem@B15-DOM.test'), '{}'::jsonb, 'domínio da lista passa com maiúsculas');
select is(pg_temp.refused('fora@b15-fora.test'), 'signup_not_allowed', 'e-mail fora da lista é recusado');
select is(pg_temp.refused('outra@b15-allow.test'), 'signup_not_allowed', 'outro usuário do mesmo domínio de um e-mail da lista é recusado');
select is(pg_temp.refused('x@sub.b15-dom.test'), 'signup_not_allowed', 'subdomínio de domínio da lista é recusado');
select is(pg_temp.refused(null), 'signup_not_allowed', 'e-mail nulo é recusado');
select is(pg_temp.refused(''), 'signup_not_allowed', 'e-mail vazio é recusado');
select is(pg_temp.refused('   '), 'signup_not_allowed', 'e-mail só com espaços é recusado');
select is(public.before_user_created_hook('{}'::jsonb) -> 'error' ->> 'message', 'signup_not_allowed', 'evento sem usuário é recusado');
select is(pg_temp.refused('a@b15-dom.test@b15-fora.test'), 'signup_not_allowed', 'dois @ é recusado');
select is(pg_temp.refused('semarroba'), 'signup_not_allowed', 'sem @ é recusado');
select is(pg_temp.hook('fora@b15-fora.test'),
  '{"error": {"http_code": 403, "message": "signup_not_allowed"}}'::jsonb, 'recusa tem o corpo exato (403 signup_not_allowed)');

-- Papéis
-- O postgres não consegue virar supabase_auth_admin; prova o "definer" com um papel sem acesso à tabela
-- (grant temporário, desfeito no rollback): a função lê a lista mesmo assim.
grant execute on function public.before_user_created_hook(jsonb) to service_role;
set local role service_role;
select is(public.before_user_created_hook('{"user":{"email":"qualquer@b15-dom.test"}}'::jsonb), '{}'::jsonb, 'a função lê a lista por security definer, mesmo para quem não tem acesso à tabela');
reset role;
set local role authenticated;
select throws_ok($$select * from public.beta_allowlist$$, '42501', null, 'authenticated não lê a lista');
reset role;
set local role service_role;
select throws_ok($$insert into public.beta_allowlist (email) values ('s@b15-x.test')$$, '42501', null, 'service_role não escreve na lista');
reset role;

select * from finish();
rollback;
