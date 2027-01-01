-- i18n (Júlia): colunas de idioma (scans.locale, projects.authorization_locale, waitlist.locale), tudo validado pela
-- lista en/es/pt-BR. Não supõe banco vazio: usa usuários próprios (@example.test) e e-mails @i18n.test.
-- Rodar: pnpm db:test
begin;
select plan(43);

create temp table _u (k text primary key, id uuid not null, pid uuid not null);
insert into _u select k, gen_random_uuid(), gen_random_uuid() from unnest(array['a','b','c','d','e','f']) as k;
grant select on _u to authenticated, service_role;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
select pid, id, 'Proj ' || k, 'https://example.com/', 'v1' from _u;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- ===== 1) colunas: tipo, not null, default =====
select is((select format_type(atttypid, atttypmod) || '/' || attnotnull::text || '/' || pg_get_expr(d.adbin, d.adrelid)
             from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
            where a.attrelid = 'public.scans'::regclass and a.attname = 'locale'),
          'text/true/''en''::text', 'scans.locale: text, not null, default en');
select is((select format_type(atttypid, atttypmod) || '/' || attnotnull::text || '/' || pg_get_expr(d.adbin, d.adrelid)
             from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
            where a.attrelid = 'public.projects'::regclass and a.attname = 'authorization_locale'),
          'text/true/''en''::text', 'projects.authorization_locale: text, not null, default en');
select is((select format_type(atttypid, atttypmod) || '/' || attnotnull::text
             from pg_attribute where attrelid = 'public.waitlist'::regclass and attname = 'locale'),
          'text/false', 'waitlist.locale: text, opcional');
select is((select locale from public.scans where false), null, 'scans.locale é legível pela tabela');

-- ===== 2) a lista en/es/pt-BR vale nas três tabelas (insert direto, como postgres) =====
insert into public.scans (project_id, user_id, status, target_url)
select pid, id, 'completed', 'https://example.com/' from _u where k = 'a';
select is((select s.locale from public.scans s join _u on _u.id = s.user_id where _u.k = 'a'), 'en', 'scan sem locale nasce en');
select lives_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                  select pid, id, 'completed', 'https://example.com/', 'es' from _u where k = 'a'$$, 'scans aceita es');
select lives_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                  select pid, id, 'completed', 'https://example.com/', 'pt-BR' from _u where k = 'a'$$, 'scans aceita pt-BR');
select throws_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                   select pid, id, 'completed', 'https://example.com/', 'pt' from _u where k = 'a'$$, '23514', null, 'scans recusa pt (só pt-BR)');
select throws_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                   select pid, id, 'completed', 'https://example.com/', 'EN' from _u where k = 'a'$$, '23514', null, 'scans recusa EN (maiúsculas)');
select throws_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                   select pid, id, 'completed', 'https://example.com/', '' from _u where k = 'a'$$, '23514', null, 'scans recusa vazio');
select throws_ok($$insert into public.scans (project_id, user_id, status, target_url, locale)
                   select pid, id, 'completed', 'https://example.com/', null from _u where k = 'a'$$, '23502', null, 'scans recusa nulo');
select is((select authorization_locale from public.projects p join _u on _u.id = p.user_id where _u.k = 'a'), 'en', 'projeto sem idioma nasce en');
select throws_ok($$update public.projects set authorization_locale = 'fr'$$, '23514', null, 'projects recusa fr');
select throws_ok($$update public.projects set authorization_locale = 'pt'$$, '23514', null, 'projects recusa pt (só pt-BR)');
select throws_ok($$insert into public.waitlist (email, locale) values ('x@i18n.test', 'fr')$$, '23514', null, 'waitlist recusa fr');
select lives_ok($$insert into public.waitlist (email, locale) values ('ok@i18n.test', 'pt-BR')$$, 'waitlist aceita pt-BR');

-- ===== 3) o usuário grava o idioma da autorização no INSERT do projeto e nunca mais muda =====
set local role authenticated;
select pg_temp.as_user('b');
select lives_ok($$insert into public.projects (name, base_url, authorization_statement_version, authorization_locale)
                   values ('Novo es', 'https://example.org/', 'v1', 'es')$$, 'authenticated cria projeto informando o idioma da autorização');
select throws_ok($$insert into public.projects (name, base_url, authorization_statement_version, authorization_locale)
                   values ('Ruim', 'https://example.org/', 'v1', 'fr')$$, '23514', null, 'authenticated: idioma fora da lista é recusado');
select throws_ok($$update public.projects set authorization_locale = 'pt-BR'$$, '42501', null, 'authenticated não altera authorization_locale');
select throws_ok($$insert into public.scans (project_id, user_id, target_url, locale)
                   select pid, id, 'https://example.com/', 'es' from _u where k = 'b'$$, '42501', null, 'authenticated não insere scan direto');
select throws_ok($$update public.scans set locale = 'es'$$, '42501', null, 'authenticated não altera scans.locale');
reset role;
select is((select authorization_locale from public.projects where name = 'Novo es'), 'es', 'o idioma da autorização ficou gravado');

-- ===== 4) request_scan(uuid, text): idioma validado pela lista =====
set local role authenticated;
select pg_temp.as_user('c');
select lives_ok($$select public.request_scan((select pid from _u where k = 'c'), 'pt-BR')$$, 'request_scan com pt-BR');
reset role;
select is((select s.locale from public.scans s join _u on _u.id = s.user_id where _u.k = 'c'), 'pt-BR', 'o scan guarda pt-BR');

set local role authenticated;
select pg_temp.as_user('d');
select lives_ok($$select public.request_scan((select pid from _u where k = 'd'))$$, 'request_scan só com o projeto continua valendo');
reset role;
select is((select s.locale from public.scans s join _u on _u.id = s.user_id where _u.k = 'd'), 'en', 'sem idioma: en');

set local role authenticated;
select pg_temp.as_user('e');
select lives_ok($$select public.request_scan((select pid from _u where k = 'e'), null)$$, 'request_scan com idioma nulo');
reset role;
select is((select s.locale from public.scans s join _u on _u.id = s.user_id where _u.k = 'e'), 'en', 'idioma nulo vira en');

set local role authenticated;
select pg_temp.as_user('f');
select throws_ok($$select public.request_scan((select pid from _u where k = 'f'), 'fr')$$, '22023', 'invalid_locale', 'request_scan recusa fr');
select throws_ok($$select public.request_scan((select pid from _u where k = 'f'), 'pt')$$, '22023', 'invalid_locale', 'request_scan recusa pt');
select throws_ok($$select public.request_scan((select pid from _u where k = 'f'), '')$$, '22023', 'invalid_locale', 'request_scan recusa vazio');
reset role;
select is((select count(*)::int from public.scans s join _u on _u.id = s.user_id where _u.k = 'f'), 0, 'idioma inválido não cria scan');

-- o worker (service_role) lê o idioma do scan
set local role service_role;
select is((select s.locale from public.scans s join _u on _u.id = s.user_id where _u.k = 'c'), 'pt-BR', 'service_role lê scans.locale');
reset role;

-- ===== 5) join_waitlist(text, text): idioma opcional, fora da lista vira NULL =====
select lives_ok($$select public.join_waitlist('es@i18n.test', 'es')$$, 'join_waitlist com es');
select is((select locale from public.waitlist where email = 'es@i18n.test'), 'es', 'a lista guarda es');
select lives_ok($$select public.join_waitlist('fr@i18n.test', 'fr')$$, 'join_waitlist com idioma fora da lista não falha');
select is((select locale from public.waitlist where email = 'fr@i18n.test'), null, 'fora da lista: guarda NULL');
select lives_ok($$select public.join_waitlist('sem@i18n.test')$$, 'join_waitlist só com o e-mail continua valendo');
select is((select locale from public.waitlist where email = 'sem@i18n.test'), null, 'sem idioma: NULL');
select public.join_waitlist('es@i18n.test', 'pt-BR');
select is((select locale from public.waitlist where email = 'es@i18n.test'), 'es', 'e-mail repetido não muda o idioma já guardado');

-- ===== 6) assinaturas, grants e RLS =====
select ok(to_regprocedure('public.request_scan(uuid)') is null and to_regprocedure('public.join_waitlist(text)') is null,
          'as assinaturas antigas sumiram (nada de chamada ambígua)');
select ok(has_function_privilege('authenticated', 'public.request_scan(uuid, text)', 'execute')
      and not has_function_privilege('anon', 'public.request_scan(uuid, text)', 'execute')
      and has_function_privilege('anon', 'public.join_waitlist(text, text)', 'execute')
      and not has_function_privilege('service_role', 'public.join_waitlist(text, text)', 'execute'),
      'grants das funções novas iguais aos das antigas');
select ok(not has_column_privilege('anon', 'public.waitlist', 'locale', 'select')
      and not has_column_privilege('authenticated', 'public.waitlist', 'locale', 'select,insert,update')
      and not has_column_privilege('service_role', 'public.waitlist', 'locale', 'select,insert,update'),
      'waitlist.locale continua sem acesso pela API');

select * from finish();
rollback;
