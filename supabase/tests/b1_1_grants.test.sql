-- B1.1 (Júlia): grants explícitos do service_role e tabelas novas sem acesso por padrão.
-- Rodar: pnpm db:test
begin;
select plan(13);

insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test', '{}', '{}', now(), now());
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
values ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Proj A', 'https://example.com', 'v1');
insert into public.scans (id, project_id, user_id, status, target_url)
values ('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'running', 'https://example.com');

-- Nas 6 tabelas, service_role tem só select/insert/update/delete
select is((select count(*)::int
             from unnest(array['profiles','projects','scans','test_cases','findings','scan_artifacts']) t,
                  unnest(array['truncate','references','trigger']) p
            where has_table_privilege('service_role', 'public.' || t, p)),
          0, 'service_role não tem truncate/references/trigger nas 6 tabelas');
select is((select count(*)::int
             from unnest(array['profiles','projects','scans','test_cases','findings','scan_artifacts']) t,
                  unnest(array['select','insert','update','delete']) p
            where has_table_privilege('service_role', 'public.' || t, p)),
          24, 'service_role tem select/insert/update/delete nas 6 tabelas');
select is((select count(*)::int
             from unnest(array['profiles','projects','scans','test_cases','findings','scan_artifacts']) t,
                  unnest(array['truncate','references','trigger','insert']) p
            where has_table_privilege('anon', 'public.' || t, p)),
          0, 'anon não tem privilégio algum de escrita nas 6 tabelas');

-- service_role (worker)
set local role service_role;
select lives_ok($$insert into public.test_cases (scan_id, user_id, category, name, status)
                   values ('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','navigation','initial_load','passed')$$,
                'service_role insere em test_cases');
select lives_ok($$update public.scans set status = 'completed', finished_at = now() where id = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1'$$,
                'service_role atualiza scans');
select throws_ok($$truncate public.test_cases$$, '42501', null, 'service_role não executa truncate em test_cases');
select throws_ok($$truncate public.scans cascade$$, '42501', null, 'service_role não executa truncate em scans');
select lives_ok($$select * from public.claim_next_scan('w1', 120)$$, 'service_role segue executando claim_next_scan');
reset role;

-- Tabela nova (criada como nas migrations) nasce sem acesso para ninguém da API
create table public._grants_probe (id int primary key, user_id uuid);
alter table public._grants_probe enable row level security;

set local role authenticated;
select throws_ok($$select * from public._grants_probe$$, '42501', null, 'tabela nova sem grants: authenticated não lê');
select throws_ok($$insert into public._grants_probe values (1, null)$$, '42501', null, 'tabela nova sem grants: authenticated não insere');
select throws_ok($$truncate public._grants_probe$$, '42501', null, 'tabela nova sem grants: authenticated não executa truncate');
reset role;
set local role service_role;
select throws_ok($$select * from public._grants_probe$$, '42501', null, 'tabela nova sem grants: service_role também não lê');
reset role;
select is((select count(*)::int
             from unnest(array['anon','authenticated','service_role']) r,
                  unnest(array['select','insert','update','delete','truncate','references','trigger']) p
            where has_table_privilege(r, 'public._grants_probe', p)),
          0, 'tabela nova nasce sem nenhum privilégio para anon/authenticated/service_role');

select * from finish();
rollback;
