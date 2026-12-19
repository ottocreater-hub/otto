-- B1.6 (Júlia): lista de espera do beta fechado (plano 7.13). Não supõe tabela vazia: usa e-mails próprios
-- (@b16.test) e conta só as linhas deles. Rodar: pnpm db:test
begin;
select plan(44);

create function pg_temp.n(p_email text) returns bigint language sql as $$
  select count(*) from public.waitlist where email = p_email
$$;

-- Estrutura e privilégios
select ok((select relrowsecurity from pg_class where oid = 'public.waitlist'::regclass), 'waitlist tem RLS ligado');
select is((select count(*) from pg_policies where schemaname = 'public' and tablename = 'waitlist'), 0::bigint, 'waitlist sem policy');
select ok(not has_table_privilege('anon', 'public.waitlist', 'select,insert,update,delete'), 'anon sem acesso à tabela');
select ok(not has_table_privilege('authenticated', 'public.waitlist', 'select,insert,update,delete'), 'authenticated sem acesso à tabela');
select ok(not has_table_privilege('service_role', 'public.waitlist', 'select,insert,update,delete'), 'service_role sem acesso à tabela');
select ok(has_function_privilege('anon', 'public.join_waitlist(text, text)', 'execute'), 'anon executa join_waitlist');
select ok(has_function_privilege('authenticated', 'public.join_waitlist(text, text)', 'execute'), 'authenticated executa join_waitlist');
select ok(not has_function_privilege('service_role', 'public.join_waitlist(text, text)', 'execute'), 'service_role não executa join_waitlist');
select ok(not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                      where p.oid = 'public.join_waitlist(text, text)'::regprocedure and a.grantee = 0), 'public (todos) não executa join_waitlist');
select ok((select prosecdef from pg_proc where oid = 'public.join_waitlist(text, text)'::regprocedure), 'join_waitlist é security definer');
select ok((select 'search_path=""' = any (proconfig) from pg_proc where oid = 'public.join_waitlist(text, text)'::regprocedure), 'join_waitlist tem search_path vazio');
select is((select provolatile::text from pg_proc where oid = 'public.join_waitlist(text, text)'::regprocedure), 'v', 'join_waitlist é volatile');
select is((select prorettype::regtype::text from pg_proc where oid = 'public.join_waitlist(text, text)'::regprocedure), 'void', 'join_waitlist não devolve nada');

-- Checks da tabela
select throws_ok($$insert into public.waitlist (email) values ('Maiuscula@b16.test')$$, '23514', null, 'e-mail com maiúscula: recusado');
select throws_ok($$insert into public.waitlist (email) values (' espaco@b16.test ')$$, '23514', null, 'e-mail com espaços nas pontas: recusado');
select throws_ok($$insert into public.waitlist (email) values (repeat('a', 250) || '@b16.test')$$, '23514', null, 'e-mail com mais de 254 caracteres: recusado');

-- Função: normaliza, não duplica, não erra para repetido
select lives_ok($$select public.join_waitlist('  Ana@B16.TEST ')$$, 'entra com maiúsculas e espaços');
select is(pg_temp.n('ana@b16.test'), 1::bigint, 'e-mail normalizado gravado uma vez');
select lives_ok($$select public.join_waitlist('ana@b16.test')$$, 'e-mail repetido não dá erro');
select is(pg_temp.n('ana@b16.test'), 1::bigint, 'e-mail repetido não duplica');
select lives_ok($$select public.join_waitlist('bia@b16.test')$$, 'entra um e-mail novo');
select is((select count(*) from public.waitlist where email = 'bia@b16.test' and created_at is not null), 1::bigint, 'guarda e-mail e data');

-- Formato inválido: 22023
select throws_ok($$select public.join_waitlist(null)$$, '22023', 'invalid_email', 'nulo é recusado');
select throws_ok($$select public.join_waitlist('')$$, '22023', 'invalid_email', 'vazio é recusado');
select throws_ok($$select public.join_waitlist('   ')$$, '22023', 'invalid_email', 'só espaços é recusado');
select throws_ok($$select public.join_waitlist('semarroba')$$, '22023', 'invalid_email', 'sem @ é recusado');
select throws_ok($$select public.join_waitlist('a@')$$, '22023', 'invalid_email', 'sem domínio é recusado');
select throws_ok($$select public.join_waitlist('@b16.test')$$, '22023', 'invalid_email', 'sem usuário é recusado');
select throws_ok($$select public.join_waitlist('a@b@b16.test')$$, '22023', 'invalid_email', 'dois @ é recusado');
select throws_ok($$select public.join_waitlist('a b@b16.test')$$, '22023', 'invalid_email', 'espaço no meio é recusado');
select throws_ok($$select public.join_waitlist(E'a\tb@b16.test')$$, '22023', 'invalid_email', 'tab no meio é recusado');
select throws_ok($$select public.join_waitlist(E'a\nb@b16.test')$$, '22023', 'invalid_email', 'quebra de linha é recusada');
select throws_ok($$select public.join_waitlist(repeat('a', 250) || '@b16.test')$$, '22023', 'invalid_email', 'mais de 254 caracteres é recusado');

-- Papéis
set local role anon;
select throws_ok($$select * from public.waitlist$$, '42501', null, 'anon não lê a lista');
select lives_ok($$select public.join_waitlist('anon@b16.test')$$, 'anon entra pela função');
reset role;
select is(pg_temp.n('anon@b16.test'), 1::bigint, 'a entrada de anon foi gravada');
set local role authenticated;
select throws_ok($$insert into public.waitlist (email) values ('auth@b16.test')$$, '42501', null, 'authenticated não escreve direto na lista');
select lives_ok($$select public.join_waitlist('auth@b16.test')$$, 'authenticated entra pela função');
reset role;
set local role service_role;
select throws_ok($$select * from public.waitlist$$, '42501', null, 'service_role não lê a lista');
select throws_ok($$select public.join_waitlist('svc@b16.test')$$, '42501', null, 'service_role não executa a função');
reset role;

-- Tetos globais silenciosos (a função retorna sem erro e sem inserir)
insert into public.waitlist (email, created_at)
select 'hora' || g || '@b16.test', now() from generate_series(1, 300) g;
select lives_ok($$select public.join_waitlist('teto-hora@b16.test')$$, 'teto de 300/hora: sem erro');
select is(pg_temp.n('teto-hora@b16.test'), 0::bigint, 'teto de 300/hora: não insere');

-- Tira as linhas da última hora e enche o total: 10 mil
update public.waitlist set created_at = now() - interval '2 hours' where created_at > now() - interval '1 hour';
insert into public.waitlist (email, created_at)
select 'total' || g || '@b16.test', now() - interval '3 hours' from generate_series(1, 10000) g;
select lives_ok($$select public.join_waitlist('teto-total@b16.test')$$, 'teto de 10 mil: sem erro');
select is(pg_temp.n('teto-total@b16.test'), 0::bigint, 'teto de 10 mil: não insere');

select * from finish();
rollback;
