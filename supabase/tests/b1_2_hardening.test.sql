-- B1.2 (Júlia): hardening do banco. Não supõe banco vazio: só usa ids próprios.
-- Rodar: pnpm db:test
begin;
select plan(29);

insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.test', '{}', '{}', now(), now());
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at)
select id, id, now(), now() from auth.users where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
values ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Proj A', 'https://example.com/a?x=1#f', 'v1');
-- scan em execução, com pedido de cancelamento antigo (1 hora atrás)
insert into public.scans (id, project_id, user_id, status, target_url, locked_by, lease_expires_at, cancel_requested_at)
values ('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'running', 'https://example.com', 'w1', now() + interval '1 minute', now() - interval '1 hour');

-- ===== 1) cancel_scan preserva o primeiro pedido =====
create temp table _before as
  select cancel_requested_at as t from public.scans where id = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', true);
select lives_ok($$select public.cancel_scan('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1')$$, 'cancel_scan em scan running com pedido anterior');
reset role;
select is((select cancel_requested_at from public.scans where id = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1'),
          (select t from _before), 'cancel_scan não reescreve cancel_requested_at');
select is((select status::text from public.scans where id = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1'), 'running',
          'cancel_scan em running só marca o pedido (o worker encerra)');
update public.scans set status = 'completed', finished_at = now() where id = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1';

-- ===== 2) lease inválido: 22023 =====
set local role service_role;
select throws_ok($$select * from public.claim_next_scan('w1', null)$$, '22023', 'invalid_lease_seconds', 'claim_next_scan rejeita lease nulo');
select throws_ok($$select * from public.claim_next_scan('w1', 9)$$,    '22023', 'invalid_lease_seconds', 'claim_next_scan rejeita lease 9');
select throws_ok($$select * from public.claim_next_scan('w1', 901)$$,  '22023', 'invalid_lease_seconds', 'claim_next_scan rejeita lease 901');
select throws_ok($$select * from public.claim_next_scan('w1', 0)$$,    '22023', 'invalid_lease_seconds', 'claim_next_scan rejeita lease 0');
select throws_ok($$select * from public.claim_next_scan('w1', -5)$$,   '22023', 'invalid_lease_seconds', 'claim_next_scan rejeita lease negativo');
select lives_ok($$select * from public.claim_next_scan('w1', 10)$$,  'claim_next_scan aceita lease 10');
select lives_ok($$select * from public.claim_next_scan('w1', 900)$$, 'claim_next_scan aceita lease 900');
select throws_ok($$select public.extend_scan_lease('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'w1', null)$$, '22023', 'invalid_lease_seconds', 'extend_scan_lease rejeita lease nulo');
select throws_ok($$select public.extend_scan_lease('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'w1', 9)$$,    '22023', 'invalid_lease_seconds', 'extend_scan_lease rejeita lease 9');
select throws_ok($$select public.extend_scan_lease('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'w1', 901)$$,  '22023', 'invalid_lease_seconds', 'extend_scan_lease rejeita lease 901');
select lives_ok($$select public.extend_scan_lease('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'w1', 10)$$,  'extend_scan_lease aceita lease 10');
select lives_ok($$select public.extend_scan_lease('c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1', 'w1', 900)$$, 'extend_scan_lease aceita lease 900');
reset role;
-- scan próprio, elegível: claim com lease válido sempre define lease_expires_at
insert into public.projects (id, user_id, name, base_url, authorization_statement_version)
values ('a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Proj A2', 'https://example.org', 'v1');
insert into public.scans (id, project_id, user_id, status, target_url, created_at)
values ('c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2', 'a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'queued', 'https://example.org', now() - interval '100 years');
select is((select count(*)::int from public.claim_next_scan('w1', 60) where id = 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2' and lease_expires_at is not null),
          1, 'claim com lease válido sempre define lease_expires_at');

-- ===== 3) base_url: sem \, espaço nem controle =====
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x','https://example.com\@127.0.0.1','v1')$$, '23514', null, 'base_url rejeita barra invertida antes de @');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x','https://example.com/a\b','v1')$$, '23514', null, 'base_url rejeita barra invertida no path');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x','https://example.com\evil.com','v1')$$, '23514', null, 'base_url rejeita barra invertida logo após o host');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x','https://example.com/a b','v1')$$, '23514', null, 'base_url rejeita espaço no path');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x',E'https://example.com/a\tb','v1')$$, '23514', null, 'base_url rejeita tab');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x',E'https://example.com/\nb','v1')$$, '23514', null, 'base_url rejeita nova linha');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x',E'https://example.com/\x7fb','v1')$$, '23514', null, 'base_url rejeita DEL (0x7f)');
select throws_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','x',E'https://example.com/\x01b','v1')$$, '23514', null, 'base_url rejeita controle (0x01)');
select lives_ok($$insert into public.projects (user_id, name, base_url, authorization_statement_version) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ok','http://example.com/a/b?q=1&r=2#frag','v1')$$, 'base_url válida continua aceita');

-- ===== 4) set_updated_at não é executável pela API =====
select is((select count(*)::int from unnest(array['anon','authenticated']) r
            where has_function_privilege(r, 'public.set_updated_at()', 'execute')),
          0, 'anon/authenticated não executam set_updated_at');
select is(has_function_privilege('public', 'public.set_updated_at()', 'execute'), false, 'PUBLIC não executa set_updated_at');
-- e o trigger continua funcionando para quem atualiza a linha
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}', true);
select lives_ok($$update public.projects set name = 'Renomeado' where id = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1'$$, 'trigger set_updated_at segue funcionando');
reset role;

-- ===== 5) sequence nova nasce sem acesso =====
create sequence public._seq_probe;
select is((select count(*)::int
             from unnest(array['anon','authenticated','service_role']) r,
                  unnest(array['usage','select','update']) p
            where has_sequence_privilege(r, 'public._seq_probe', p)),
          0, 'sequence nova nasce sem privilégio para anon/authenticated/service_role');

select * from finish();
rollback;
