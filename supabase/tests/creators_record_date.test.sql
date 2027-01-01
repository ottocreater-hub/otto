-- Data de gravação dos cards (record_date). Usuários próprios @example.test. Rodar: pnpm db:test
begin;
select plan(35);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@recdate.example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
create temp table _t (k text primary key, id uuid, token text);
grant select, insert, update on _t to authenticated, anon;
create temp table _c (k text primary key, id uuid);
grant select, insert, update on _c to authenticated, anon;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated, anon;
create function pg_temp.tok(p_k text) returns text language sql as $$ select token from _t where k = p_k $$;
grant execute on function pg_temp.tok(text) to authenticated, anon;
create function pg_temp.cid(p_k text) returns uuid language sql as $$ select id from _c where k = p_k $$;
grant execute on function pg_temp.cid(text) to authenticated, anon;
create function pg_temp.upd_rec(p_title text, p_d date) returns int language plpgsql as $$
declare n int; begin update public.content_cards set record_date = p_d where title = p_title; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.upd_rec(text, date) to authenticated, anon;

set local role authenticated;
select pg_temp.as_user('a');
insert into _t select 'a', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('rd a') as r) s;
select pg_temp.as_user('b');
insert into _t select 'b', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('rd b') as r) s;
reset role;

-- ===== 1) estrutura e privilégios =====
select is((select data_type || ':' || is_nullable from information_schema.columns
            where table_schema = 'public' and table_name = 'content_cards' and column_name = 'record_date'),
          'date:YES', 'record_date é date e aceita nulo');
select ok(exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'content_cards_record_idx'
                    and indexdef like '%(user_id, record_date)%' and indexdef like '%WHERE (record_date IS NOT NULL)%'),
          'índice parcial (user_id, record_date) existe');
select ok(has_column_privilege('authenticated', 'public.content_cards', 'record_date', 'insert')
      and has_column_privilege('authenticated', 'public.content_cards', 'record_date', 'update')
      and has_column_privilege('authenticated', 'public.content_cards', 'record_date', 'select'),
      'authenticated lê, insere e atualiza record_date');
select ok(not has_column_privilege('anon', 'public.content_cards', 'record_date', 'select')
      and not has_column_privilege('anon', 'public.content_cards', 'record_date', 'insert')
      and not has_column_privilege('anon', 'public.content_cards', 'record_date', 'update')
      and not has_column_privilege('service_role', 'public.content_cards', 'record_date', 'select,insert,update'),
      'anon e service_role não têm grant em record_date');
select ok((select relrowsecurity from pg_class where oid = 'public.content_cards'::regclass), 'RLS segue ligado em content_cards');

-- ===== 2) web (authenticated) =====
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$insert into public.content_cards (title, platform, record_date) values ('Gravar A', 'tiktok', '2027-03-10')$$,
                'a cria cartão com record_date');
select is((select record_date::text from public.content_cards where title = 'Gravar A'), '2027-03-10', 'a lê o record_date do próprio cartão');
select lives_ok($$insert into public.content_cards (title, platform) values ('Sem data A', 'x')$$, 'cartão sem record_date continua válido');
select is((select record_date from public.content_cards where title = 'Sem data A'), null, 'record_date nasce nulo');
select is(pg_temp.upd_rec('Sem data A', '2027-03-11'), 1, 'a define record_date no próprio cartão');
select is(pg_temp.upd_rec('Sem data A', null), 1, 'a apaga record_date (null)');
select throws_ok($$update public.content_cards set record_date = '2027-02-30' where title = 'Gravar A'$$, '22008', null, 'data inexistente é recusada pelo tipo date');
reset role;

set local role authenticated;
select pg_temp.as_user('b');
select is((select count(*)::int from public.content_cards where record_date is not null), 0, 'b não vê o record_date do cartão do a');
select is(pg_temp.upd_rec('Gravar A', '2030-01-01'), 0, 'b não altera o record_date do a');
reset role;
select is((select record_date::text from public.content_cards where title = 'Gravar A'), '2027-03-10', 'o record_date do a segue intacto');

set local role anon;
select throws_ok($$select record_date from public.content_cards$$, '42501', null, 'anon não lê record_date');
select throws_ok($$update public.content_cards set record_date = '2030-01-01'$$, '42501', null, 'anon não altera record_date');
reset role;

-- ===== 3) MCP =====
set local role anon;
insert into _c select 'c1', (r->>'id')::uuid
  from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'),
    '[{"title":"MCP com gravação","platform":"youtube","scheduled_date":"2027-04-20","record_date":"2027-04-15"}]')) r;
insert into _c select 'c2', (r->>'id')::uuid
  from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"MCP sem gravação","platform":"x"}]')) r;
reset role;
select is((select record_date::text from public.content_cards where id = pg_temp.cid('c1')), '2027-04-15', 'create_cards grava record_date');
select is((select scheduled_date::text from public.content_cards where id = pg_temp.cid('c1')), '2027-04-20', 'scheduled_date segue independente do record_date');
select is((select record_date from public.content_cards where id = pg_temp.cid('c2')), null, 'create_cards sem record_date deixa nulo');

set local role anon;
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"record_date":"2027-05-01"}') ->> 'record_date', '2027-05-01',
          'update_card define record_date e devolve no JSON');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"title":"Outro título"}') ->> 'record_date', '2027-05-01',
          'update sem a chave não mexe no record_date');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"scheduled_date":"2027-05-09"}') ->> 'record_date', '2027-05-01',
          'mudar scheduled_date não mexe no record_date');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"record_date":null}') -> 'record_date', 'null'::jsonb,
          'record_date null apaga');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"record_date":"2026-02-30"}')$$,
                 '22023', 'invalid_card', 'update: 2026-02-30 dá invalid_card');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"record_date":"amanhã"}')$$,
                 '22023', 'invalid_card', 'update: "amanhã" dá invalid_card');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('c2'), '{"record_date":20270501}')$$,
                 '22023', 'invalid_card', 'update: número dá invalid_card');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x"},{"title":"t","platform":"x","record_date":"2026-02-30"}]')$$,
                 '22023', 'invalid_card', 'create_cards: data inválida dá invalid_card');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('b'), pg_temp.cid('c1'), '{"record_date":"2030-01-01"}')$$,
                 'P0002', 'card_not_found', 'b não altera o record_date do cartão do a pelo MCP');
reset role;
select is((select count(*)::int from public.content_cards where title = 't'), 0, 'create_cards é tudo ou nada com record_date inválido');
select is((select record_date::text from public.content_cards where id = pg_temp.cid('c1')), '2027-04-15', 'o record_date do c1 segue intacto');

-- ===== 4) list_cards =====
set local role anon;
select is((select (e ->> 'record_date') from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e
            where e ->> 'id' = pg_temp.cid('c1')::text), '2027-04-15', 'list_cards devolve record_date');
select is((select (e -> 'record_date') from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e
            where e ->> 'id' = pg_temp.cid('c2')::text), 'null'::jsonb, 'list_cards devolve record_date nulo como null');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), null, null, '2027-04-15', '2027-04-15')), 0,
          'o filtro from/to olha só scheduled_date (record_date 15/04 não entra)');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), null, null, '2027-04-20', '2027-04-20')), 1,
          'o filtro from/to acha pelo scheduled_date (20/04)');
reset role;

select * from finish();
rollback;
