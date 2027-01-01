-- B1.4 (Júlia): registro de uso (scan_usage) — apagar projeto não zera os limites. Não supõe banco vazio.
-- Rodar: pnpm db:test
begin;
select plan(22);

create temp table _u (k text primary key, id uuid not null, pid uuid not null);
insert into _u
select k, gen_random_uuid(), gen_random_uuid()
from unnest(array['del10','del30','fault','blocked','nocode','priv','retry','sync']) as k;
grant select on _u to authenticated, service_role;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
select pid, id, 'Proj ' || k, 'https://example.com/', 'v1' from _u;

create function pg_temp.seed(p_k text, p_n int, p_status public.scan_status, p_code text default null) returns void
language sql as $$
  insert into public.scans (project_id, user_id, status, target_url, error_code)
  select u.pid, u.id, p_status, 'https://example.com/', p_code from _u u, generate_series(1, p_n) where u.k = p_k
$$;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;

-- ===== 1) a tabela e o isolamento =====
select ok((select relrowsecurity from pg_class where oid = 'public.scan_usage'::regclass), 'scan_usage tem RLS ligado');
select is((select count(*)::int from pg_policies where schemaname='public' and tablename='scan_usage'), 0, 'scan_usage não tem policy');
select is((select count(*)::int from pg_constraint where conrelid='public.scan_usage'::regclass and contype='f'
           and confrelid='public.scans'::regclass), 0, 'scan_usage não tem FK para scans');
select ok(not has_table_privilege('anon','public.scan_usage','select')
      and not has_table_privilege('authenticated','public.scan_usage','select')
      and not has_table_privilege('service_role','public.scan_usage','select')
      and not has_table_privilege('authenticated','public.scan_usage','insert,update,delete,truncate,references,trigger'),
      'anon, authenticated e service_role sem nenhum privilégio em scan_usage');

-- ===== 2) o trigger mantém o registro =====
select pg_temp.seed('sync', 1, 'queued');
select is((select count(*)::int from public.scan_usage u join _u on _u.id = u.user_id where _u.k='sync'), 1, 'insert em scans cria a linha de uso');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='sync'), false, 'scan novo nasce sem otto_fault');

update public.scans set status='failed', error_code='timeout', finished_at=now() where user_id=(select id from _u where k='sync');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='sync'), true, 'failed/timeout marca otto_fault');

select pg_temp.seed('fault', 1, 'running');
update public.scans set status='failed', error_code='worker_lost' where user_id=(select id from _u where k='fault');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='fault'), true, 'failed/worker_lost marca otto_fault');

select pg_temp.seed('blocked', 1, 'running');
update public.scans set status='failed', error_code='target_blocked' where user_id=(select id from _u where k='blocked');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='blocked'), false, 'failed/target_blocked NÃO isenta');

select pg_temp.seed('nocode', 1, 'running');
update public.scans set status='failed' where user_id=(select id from _u where k='nocode');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='nocode'), false, 'failed sem error_code NÃO isenta');

-- a faxina de lease (service role) também marca
select pg_temp.seed('retry', 1, 'running');
update public.scans set locked_by='w1', lease_expires_at = now() - interval '1 minute', attempts = 3 where user_id=(select id from _u where k='retry');
select public.sweep_stale_scans();
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='retry'), true, 'sweep_stale_scans (worker_lost) marca otto_fault');

-- depois de marcado, voltar para outro estado não desmarca
update public.scans set status='cancelled' where user_id=(select id from _u where k='retry');
select is((select otto_fault from public.scan_usage u join _u on _u.id = u.user_id where _u.k='retry'), true, 'otto_fault nunca é desmarcado');

-- ===== 3) apagar o projeto NÃO zera os limites =====
select pg_temp.seed('del10', 10, 'completed');
select pg_temp.seed('del30', 30, 'failed', 'timeout');

set local role authenticated;
select pg_temp.as_user('del10');
select lives_ok($$delete from public.projects where id = (select pid from _u where k='del10')$$, 'o usuário apaga o próprio projeto (grant existente)');
select pg_temp.as_user('del30');
select lives_ok($$delete from public.projects where id = (select pid from _u where k='del30')$$, 'idem, usuário do teto de 30');
reset role;

select is((select count(*)::int from public.scans where user_id in (select id from _u where k in ('del10','del30'))), 0, 'o delete cascateou: scans sumiram');
select is((select count(*)::int from public.scan_usage where user_id in (select id from _u where k in ('del10','del30'))), 40, 'mas scan_usage manteve as 40 linhas');

-- novo projeto, mesmo usuário
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
select gen_random_uuid(), id, 'Novo', 'https://example.com/', 'v1' from _u where k in ('del10','del30');

set local role authenticated;
select pg_temp.as_user('del10');
select throws_ok($$select public.request_scan((select id from public.projects where user_id=(select id from _u where k='del10') limit 1))$$,
                 'P0001', 'daily_scan_limit', 'depois de apagar o projeto, o limite de 10 continua valendo');
select pg_temp.as_user('del30');
select throws_ok($$select public.request_scan((select id from public.projects where user_id=(select id from _u where k='del30') limit 1))$$,
                 'P0001', 'daily_scan_limit', 'depois de apagar o projeto, o teto de 30 continua valendo');

-- ===== 4) authenticated não lê nem escreve em scan_usage =====
select pg_temp.as_user('priv');
select throws_ok($$select * from public.scan_usage$$, '42501', null, 'authenticated não lê scan_usage');
select throws_ok($$insert into public.scan_usage (scan_id, user_id) values (gen_random_uuid(), (select id from _u where k='priv'))$$,
                 '42501', null, 'authenticated não insere em scan_usage');
select throws_ok($$update public.scan_usage set otto_fault = true$$, '42501', null, 'authenticated não altera scan_usage');
select throws_ok($$delete from public.scan_usage$$, '42501', null, 'authenticated não apaga de scan_usage');
reset role;

select * from finish();
rollback;
