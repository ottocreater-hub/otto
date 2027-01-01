-- B1.3 (Júlia): limite diário sem falhas do Otto + teto de abuso (plano 7.9-1).
-- Não supõe banco vazio: cada cenário usa um usuário próprio, criado aqui. Rodar: pnpm db:test
begin;
select plan(19);

-- um usuário e um projeto por cenário
create temp table _u (k text primary key, id uuid not null, pid uuid not null);
insert into _u
select k, gen_random_uuid(), gen_random_uuid()
from unnest(array['ok_otto','blocked','invalid','cancelled','completed','nine','mixed','mixed2',
                  'nullcode','old','cap','cap29','cap_old','forge','active','prec']) as k;
grant select on _u to authenticated, service_role;

insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
select pid, id, 'Proj ' || k, 'https://example.com/', 'v1' from _u;

-- cria n scans do usuário k, já finalizados (ou ativos), com a idade pedida
create function pg_temp.seed(p_k text, p_n int, p_status public.scan_status, p_code text default null,
                             p_age interval default '0 seconds') returns void
language sql as $$
  insert into public.scans (project_id, user_id, status, target_url, error_code, created_at)
  select u.pid, u.id, p_status, 'https://example.com/', p_code, now() - p_age
  from _u u, generate_series(1, p_n) where u.k = p_k
$$;

-- cenários
select pg_temp.seed('ok_otto', 4, 'failed', 'internal_error');
select pg_temp.seed('ok_otto', 3, 'failed', 'timeout');
select pg_temp.seed('ok_otto', 3, 'failed', 'worker_lost');
select pg_temp.seed('blocked', 10, 'failed', 'target_blocked');
select pg_temp.seed('invalid', 10, 'failed', 'invalid_target');
select pg_temp.seed('cancelled', 10, 'cancelled');
select pg_temp.seed('completed', 10, 'completed');
select pg_temp.seed('nine', 9, 'failed', 'target_blocked');
select pg_temp.seed('mixed', 9, 'completed');
select pg_temp.seed('mixed', 10, 'failed', 'timeout');
select pg_temp.seed('mixed2', 9, 'completed');
select pg_temp.seed('mixed2', 1, 'failed', 'target_blocked');
select pg_temp.seed('nullcode', 10, 'failed');
select pg_temp.seed('old', 10, 'cancelled', null, interval '25 hours');
select pg_temp.seed('cap', 20, 'failed', 'timeout');
select pg_temp.seed('cap', 10, 'failed', 'internal_error');
select pg_temp.seed('cap29', 29, 'failed', 'timeout');
select pg_temp.seed('cap_old', 30, 'failed', 'timeout', interval '25 hours');
select pg_temp.seed('forge', 1, 'failed', 'target_blocked');
select pg_temp.seed('active', 1, 'queued');
select pg_temp.seed('prec', 10, 'completed');
select pg_temp.seed('prec', 1, 'queued');

set local role authenticated;

-- ===== limite diário: falhas do Otto não contam =====
select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='ok_otto'),'role','authenticated','session_id',(select id from _u where k='ok_otto'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='ok_otto'))), null::uuid,
            '10 falhas do Otto (internal_error, timeout, worker_lost) não bloqueiam');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='blocked'),'role','authenticated','session_id',(select id from _u where k='blocked'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='blocked'))$$, 'P0001', 'daily_scan_limit',
                 '10 failed/target_blocked bloqueiam');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='invalid'),'role','authenticated','session_id',(select id from _u where k='invalid'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='invalid'))$$, 'P0001', 'daily_scan_limit',
                 '10 failed/invalid_target bloqueiam');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='cancelled'),'role','authenticated','session_id',(select id from _u where k='cancelled'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='cancelled'))$$, 'P0001', 'daily_scan_limit',
                 '10 cancelled bloqueiam');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='completed'),'role','authenticated','session_id',(select id from _u where k='completed'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='completed'))$$, 'P0001', 'daily_scan_limit',
                 '10 completed bloqueiam');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='nine'),'role','authenticated','session_id',(select id from _u where k='nine'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='nine'))), null::uuid,
            '9 que contam: o 10º scan ainda é aceito');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='mixed'),'role','authenticated','session_id',(select id from _u where k='mixed'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='mixed'))), null::uuid,
            '9 completed + 10 falhas do Otto: só 9 contam, aceita');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='mixed2'),'role','authenticated','session_id',(select id from _u where k='mixed2'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='mixed2'))$$, 'P0001', 'daily_scan_limit',
                 '9 completed + 1 target_blocked = 10 que contam: bloqueia');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='nullcode'),'role','authenticated','session_id',(select id from _u where k='nullcode'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='nullcode'))$$, 'P0001', 'daily_scan_limit',
                 'failed sem error_code conta (conservador)');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='old'),'role','authenticated','session_id',(select id from _u where k='old'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='old'))), null::uuid,
            'scans com mais de 24 h não contam');

-- ===== teto de abuso: 30 por 24 h, conta tudo =====
select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='cap'),'role','authenticated','session_id',(select id from _u where k='cap'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='cap'))$$, 'P0001', 'daily_scan_limit',
                 'a 31ª tentativa bloqueia mesmo com só falhas do Otto');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='cap29'),'role','authenticated','session_id',(select id from _u where k='cap29'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='cap29'))), null::uuid,
            'com 29 falhas do Otto, a 30ª ainda é aceita');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='cap_old'),'role','authenticated','session_id',(select id from _u where k='cap_old'))::text, true);
select isnt((select public.request_scan((select pid from _u where k='cap_old'))), null::uuid,
            '30 falhas com mais de 24 h não travam o teto');

-- ===== regras antigas continuam =====
select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='active'),'role','authenticated','session_id',(select id from _u where k='active'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='active'))$$, 'P0001', 'scan_already_active',
                 'um scan ativo por usuário continua valendo');

select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='prec'),'role','authenticated','session_id',(select id from _u where k='prec'))::text, true);
select throws_ok($$select public.request_scan((select pid from _u where k='prec'))$$, 'P0001', 'daily_scan_limit',
                 'daily_scan_limit tem precedência sobre scan_already_active');

-- ===== o usuário não forja a isenção =====
select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k='forge'),'role','authenticated','session_id',(select id from _u where k='forge'))::text, true);
select throws_ok($$update public.scans set error_code = 'timeout'$$, '42501', null,
                 'authenticated não consegue update scans set error_code');
select throws_ok($$update public.scans set status = 'failed', error_code = 'worker_lost'$$, '42501', null,
                 'authenticated não consegue update scans set status/error_code');
reset role;

-- ===== grants e atributos preservados pelo create or replace =====
select ok(has_function_privilege('authenticated', 'public.request_scan(uuid, text)', 'execute')
          and not has_function_privilege('anon', 'public.request_scan(uuid, text)', 'execute'),
          'request_scan: authenticated executa, anon não');
select ok((select p.prosecdef and p.proconfig = array['search_path=""']
           from pg_proc p where p.oid = 'public.request_scan(uuid, text)'::regprocedure),
          'request_scan continua security definer com search_path vazio');

select * from finish();
rollback;
