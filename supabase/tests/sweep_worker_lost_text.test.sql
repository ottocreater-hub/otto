-- Plano 7.16: sweep_stale_scans grava o texto oficial de worker_lost (o mesmo de
-- apps/worker/src/orchestrator/codes.ts, SCAN_ERROR_MESSAGES.worker_lost). Não supõe banco vazio.
-- Rodar: pnpm db:test
begin;
select plan(9);

create temp table _u (k text primary key, id uuid not null, pid uuid not null);
insert into _u select k, gen_random_uuid(), gen_random_uuid() from unnest(array['lost','cancel','live']) as k;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@example.test', '{}', '{}', now(), now()
from _u;
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
select pid, id, 'Proj ' || k, 'https://example.com/', 'v1' from _u;
insert into public.scans (project_id, user_id, status, target_url, locked_by, lease_expires_at, attempts, cancel_requested_at)
select u.pid, u.id, 'running', 'https://example.com/', 'w1',
       case u.k when 'live' then now() + interval '10 minutes' else now() - interval '1 minute' end,
       3,
       case u.k when 'cancel' then now() end
from _u u;

select is(public.sweep_stale_scans() >= 2, true, 'sweep_stale_scans varre os scans com lease vencido');

select is((select error_message from public.scans s join _u on _u.id = s.user_id where _u.k = 'lost'),
          'Dino''s test stopped unexpectedly before it could finish.',
          'worker_lost: grava exatamente o texto oficial do worker');
select is((select error_code from public.scans s join _u on _u.id = s.user_id where _u.k = 'lost'), 'worker_lost', 'error_code continua worker_lost');
select is((select status::text from public.scans s join _u on _u.id = s.user_id where _u.k = 'lost'), 'failed', 'status continua failed');
select is((select locked_by from public.scans s join _u on _u.id = s.user_id where _u.k = 'lost'), null, 'o lock é liberado');

select is((select status::text || '/' || coalesce(error_code, '-') || '/' || coalesce(error_message, '-')
             from public.scans s join _u on _u.id = s.user_id where _u.k = 'cancel'),
          'cancelled/-/-', 'cancelamento pedido: cancelled, sem error_code nem texto');
select is((select status::text from public.scans s join _u on _u.id = s.user_id where _u.k = 'live'), 'running',
          'lease ainda válido: o scan não é tocado');

select ok(has_function_privilege('service_role', 'public.sweep_stale_scans()', 'execute')
      and not has_function_privilege('anon', 'public.sweep_stale_scans()', 'execute')
      and not has_function_privilege('authenticated', 'public.sweep_stale_scans()', 'execute'),
      'grants intactos: execute só para service_role');
select ok((select p.prosecdef and p.proconfig = array['search_path=""'] from pg_proc p where p.oid = 'public.sweep_stale_scans()'::regprocedure),
          'continua security definer com search_path vazio');

select * from finish();
rollback;
