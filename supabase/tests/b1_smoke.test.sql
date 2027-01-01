-- Teste de fumaça da B1 (Júlia). A suíte completa de RLS é da Beatriz (Q2).
-- Rodar: pnpm exec supabase test db
begin;
select plan(21);

-- Usuários sintéticos (inseridos como postgres; o trigger deve criar os profiles)
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test', '{}', '{"display_name":"hacker"}', now(), now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.test', '{}', '{}', now(), now());
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at)
select id, id, now(), now() from auth.users where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

-- Aceite: criar usuário gera profile, sem copiar metadata
select is((select count(*)::int from public.profiles where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 2, 'trigger cria profile para cada usuário');
select is((select display_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), null,
          'profile não copia metadata controlada pelo usuário');

-- Toda tabela de public tem RLS ligado
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity),
          0, 'toda tabela de public tem RLS ligado');

-- Dados do usuário A (como postgres, para montar o cenário)
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
values ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Proj A', 'https://example.com', 'v1');
insert into public.scans (id, project_id, user_id, status, target_url, config)
values ('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'completed', 'https://example.com', '{}');
insert into public.test_cases (scan_id, user_id, category, name, status)
values ('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'navigation', 'initial_load', 'passed');
insert into storage.objects (bucket_id, name, owner_id)
values ('scan-artifacts', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1/x.png', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select is((select public from storage.buckets where id = 'scan-artifacts'), false, 'bucket scan-artifacts é privado');

-- ===== anon =====
set local role anon;
select throws_ok($$select * from public.projects$$, '42501', null, 'anon não lê projects');
select throws_ok($$select * from public.scans$$, '42501', null, 'anon não lê scans');
select throws_ok($$select public.request_scan('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1')$$, '42501', null, 'anon não executa request_scan');
reset role;

-- ===== usuário B (alheio) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","session_id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}', true);
select is((select count(*)::int from public.projects), 0, 'B não vê projetos de A');
select is((select count(*)::int from public.scans), 0, 'B não vê scans de A');
select is((select count(*)::int from public.test_cases), 0, 'B não vê test_cases de A');
select is((select count(*)::int from storage.objects where bucket_id = 'scan-artifacts'), 0, 'B não vê objetos de A no storage');
select throws_ok($$select public.request_scan('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1')$$, 'P0002', 'project_not_found',
                 'request_scan em projeto alheio falha');
select throws_ok($$insert into public.scans (project_id, user_id, target_url) values ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','https://x.com')$$,
                 '42501', null, 'authenticated não insere direto em scans');
select throws_ok($$select * from public.claim_next_scan('w1', 120)$$, '42501', null, 'authenticated não executa claim_next_scan');
reset role;

-- ===== usuário A (dono) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', true);
select is((select count(*)::int from public.projects), 1, 'A vê o próprio projeto');
select is((select count(*)::int from storage.objects where bucket_id = 'scan-artifacts'), 1, 'A vê o próprio objeto no storage');
select throws_ok($$update public.projects set base_url = 'https://evil.example' where id = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1'$$,
                 '42501', null, 'base_url é imutável');

-- Aceite: request_scan duas vezes seguidas -> scan_already_active na segunda
-- (o scan "completed" de A não conta como ativo)
select lives_ok($$select public.request_scan('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1')$$, 'request_scan #1 ok');
select throws_ok($$select public.request_scan('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1')$$, 'P0001', 'scan_already_active',
                 'request_scan #2 retorna scan_already_active');
select lives_ok($$select public.cancel_scan((select id from public.scans where status = 'queued'))$$, 'cancel_scan cancela item em fila');
reset role;

-- ===== service_role: fila =====
set local role service_role;
-- o banco é compartilhado: só confere que NENHUM scan do usuário A (cancelado/completed) é entregue
select is((select count(*)::int from public.claim_next_scan('worker-1', 120) where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'claim_next_scan não entrega scans cancelados/concluídos');
reset role;

select * from finish();
rollback;
