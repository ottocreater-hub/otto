-- Leva B: hora de publicar (scheduled_time) e versões para outra rede (version_of). Usuários @example.test. pnpm db:test
begin;
select plan(50);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b','lim']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@timever.example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
create temp table _t (k text primary key, token text);
grant select, insert on _t to authenticated, anon;
create temp table _c (k text primary key, id uuid);
grant select, insert on _c to authenticated, anon;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
create function pg_temp.tok(p_k text) returns text language sql as $$ select token from _t where k = p_k $$;
create function pg_temp.cid(p_k text) returns uuid language sql as $$ select id from _c where k = p_k $$;
-- linhas afetadas por um comando (para o RLS, que não dá erro: só não acha a linha)
create function pg_temp.rows(p_sql text) returns int language plpgsql as $$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; end $$;
-- resposta de um erro do conector: "sqlstate|mensagem|detalhe"
create function pg_temp.err(p_sql text) returns text language plpgsql as $$
declare v_state text; v_msg text; v_detail text;
begin
  execute p_sql;
  return 'sem erro';
exception when others then
  get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text, v_detail = pg_exception_detail;
  return v_state || '|' || v_msg || '|' || v_detail;
end $$;
grant execute on function pg_temp.as_user(text), pg_temp.tok(text), pg_temp.cid(text), pg_temp.rows(text), pg_temp.err(text) to authenticated, anon;

set local role authenticated;
select pg_temp.as_user('a');
insert into _t select 'a', public.create_api_token('tv a') ->> 'token';
select pg_temp.as_user('b');
insert into _t select 'b', public.create_api_token('tv b') ->> 'token';
reset role;

-- ===== 1) estrutura e privilégios =====
select is((select data_type || ':' || is_nullable from information_schema.columns
            where table_schema = 'public' and table_name = 'content_cards' and column_name = 'scheduled_time'),
          'text:YES', 'scheduled_time é texto e aceita nulo');
select is((select data_type || ':' || is_nullable from information_schema.columns
            where table_schema = 'public' and table_name = 'content_cards' and column_name = 'version_of'),
          'uuid:YES', 'version_of é uuid e aceita nulo');
select ok(exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'content_cards_version_idx'
                    and indexdef like '%(user_id, version_of)%' and indexdef like '%WHERE (version_of IS NOT NULL)%'),
          'índice parcial (user_id, version_of) existe');
select ok(has_column_privilege('authenticated', 'public.content_cards', 'scheduled_time', 'select')
      and has_column_privilege('authenticated', 'public.content_cards', 'scheduled_time', 'insert')
      and has_column_privilege('authenticated', 'public.content_cards', 'scheduled_time', 'update'),
      'authenticated lê, insere e atualiza scheduled_time');
select ok(has_column_privilege('authenticated', 'public.content_cards', 'version_of', 'insert')
      and not has_column_privilege('authenticated', 'public.content_cards', 'version_of', 'update'),
      'version_of: insere, mas não atualiza');
select ok(not has_column_privilege('anon', 'public.content_cards', 'scheduled_time', 'select,insert,update')
      and not has_column_privilege('anon', 'public.content_cards', 'version_of', 'select,insert,update')
      and not has_column_privilege('service_role', 'public.content_cards', 'scheduled_time', 'select,insert,update')
      and not has_column_privilege('service_role', 'public.content_cards', 'version_of', 'select,insert,update'),
      'anon e service_role sem grant nas colunas novas');
select ok((select relrowsecurity from pg_class where oid = 'public.content_cards'::regclass), 'RLS segue ligado em content_cards');

-- ===== 2) site (authenticated): hora =====
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$insert into public.content_cards (title, platform, scheduled_date, scheduled_time) values ('Hora A', 'tiktok', '2027-03-10', '14:30')$$,
                'a cria cartão com dia e hora');
select is((select scheduled_time from public.content_cards where title = 'Hora A'), '14:30', 'a hora volta igual (texto)');
select lives_ok($$update public.content_cards set scheduled_time = '00:00' where title = 'Hora A'$$, '00:00 é válido');
select lives_ok($$update public.content_cards set scheduled_time = '23:59' where title = 'Hora A'$$, '23:59 é válido');
select throws_ok($$update public.content_cards set scheduled_time = '24:00' where title = 'Hora A'$$, '23514', null, '24:00 é recusada');
select throws_ok($$update public.content_cards set scheduled_time = '9:30' where title = 'Hora A'$$, '23514', null, '9:30 é recusada');
select throws_ok($$update public.content_cards set scheduled_time = '14:30:00' where title = 'Hora A'$$, '23514', null, '14:30:00 é recusada');
select lives_ok($$update public.content_cards set scheduled_date = null where title = 'Hora A'$$, 'tirar só o dia não dá erro (site antigo)');
select is((select scheduled_time from public.content_cards where title = 'Hora A'), null, 'e a hora é zerada');
select lives_ok($$insert into public.content_cards (title, platform, scheduled_time) values ('Sem dia A', 'x', '10:00')$$, 'hora sem dia não dá erro no insert');
select is((select scheduled_time from public.content_cards where title = 'Sem dia A'), null, 'mas não é guardada');
-- desfazer "tirar o dia": o site manda dia e hora juntos
update public.content_cards set scheduled_date = '2027-03-10', scheduled_time = '14:30' where title = 'Hora A';
select is((select scheduled_date::text || ' ' || scheduled_time from public.content_cards where title = 'Hora A'), '2027-03-10 14:30',
          'desfazer numa escrita só devolve dia e hora');

-- ===== 3) site: versões e isolamento =====
insert into _c select 'orig', id from public.content_cards where title = 'Hora A';
select lives_ok($$insert into public.content_cards (title, platform, version_of) values ('Versão A', 'youtube', pg_temp.cid('orig'))$$,
                'a cria versão apontando para o original');
select throws_ok($$update public.content_cards set version_of = null where title = 'Versão A'$$, '42501', null, 'update direto de version_of é negado');
select pg_temp.as_user('b');
select is((select count(*)::int from public.content_cards where scheduled_time is not null or version_of is not null), 0,
          'b não vê hora nem versões do a');
select is(pg_temp.rows($$update public.content_cards set scheduled_time = '08:00' where id = pg_temp.cid('orig')$$), 0, 'b não muda a hora do a');
select is(pg_temp.rows($$delete from public.content_cards where id = pg_temp.cid('orig')$$), 0, 'b não apaga o cartão do a');
select lives_ok($$insert into public.content_cards (title, platform, version_of) values ('Do b', 'x', pg_temp.cid('orig'))$$,
                'apontar para cartão alheio é aceito pelo site');
select is((select count(*)::int from public.content_cards where id = pg_temp.cid('orig') or version_of = pg_temp.cid('orig')), 1,
          'mas não revela nada: b só vê a própria linha');
reset role;
select is((select scheduled_time from public.content_cards where id = pg_temp.cid('orig')), '14:30', 'o cartão do a segue intacto');

set local role anon;
select throws_ok($$select scheduled_time, version_of from public.content_cards$$, '42501', null, 'anon não lê as colunas novas');
select throws_ok($$update public.content_cards set scheduled_time = '01:00'$$, '42501', null, 'anon não altera');

-- ===== 4) conector (MCP) =====
insert into _c select 'm1', (r ->> 'id')::uuid from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'),
  '[{"title":"MCP original","platform":"tiktok","scheduled_date":"2027-04-20","scheduled_time":"18:00"}]')) r;
insert into _c select 'm2', (r ->> 'id')::uuid from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'),
  jsonb_build_array(jsonb_build_object('title', 'MCP versão', 'platform', 'youtube', 'version_of', pg_temp.cid('m1'))))) r;
select is((select v ->> 'version_of' from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'),
  jsonb_build_array(jsonb_build_object('title', 'MCP cópia da cópia', 'platform', 'x', 'version_of', pg_temp.cid('m2'))))) v),
  pg_temp.cid('m1')::text, 'cópia de cópia aponta para o original');
select is((select (e ->> 'scheduled_time') || '|' || coalesce(e ->> 'version_of', 'null') from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e
            where e ->> 'id' = pg_temp.cid('m1')::text), '18:00|null', 'list_cards devolve hora e version_of');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x","scheduled_time":"10:00"}]')$$,
                 '22023', 'invalid_card', 'create: hora sem dia é recusada');
select is(pg_temp.err($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x","scheduled_date":"2027-04-20","scheduled_time":"24:00"}]')$$),
          '22023|invalid_card|cards[0].scheduled_time', 'create: 24:00 é recusada no campo certo');
select is(pg_temp.err($$select public.mcp_create_cards(pg_temp.tok('b'), jsonb_build_array(jsonb_build_object('title','t','platform','x','version_of', pg_temp.cid('m1'))))$$),
          '22023|invalid_card|cards[0].version_of', 'version_of de outra pessoa');
select is(pg_temp.err($$select public.mcp_create_cards(pg_temp.tok('b'), '[{"title":"t","platform":"x","version_of":"00000000-0000-4000-8000-00000000dead"}]')$$),
          '22023|invalid_card|cards[0].version_of', 'version_of inexistente: a mesma resposta');
select is(pg_temp.err($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x","version_of":"abc"}]')$$),
          '22023|invalid_card|cards[0].version_of', 'version_of que não é id');
select is(pg_temp.err($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m2'), jsonb_build_object('version_of', pg_temp.cid('m1')))$$),
          '22023|invalid_card|patch.version_of', 'update não aceita version_of');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_time":"09:05"}') ->> 'scheduled_time', '09:05',
          'update muda a hora');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_date":"2027-04-22"}') ->> 'scheduled_time', '09:05',
          'mudar de dia mantém a hora');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"title":"Outro"}') ->> 'scheduled_time', '09:05',
          'update sem a chave não mexe na hora');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_time":null}') -> 'scheduled_time', 'null'::jsonb,
          'scheduled_time null apaga');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_time":"08:15"}') ->> 'scheduled_time', '08:15',
          'o cartão volta a ter hora antes de perder o dia');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_date":null}') -> 'scheduled_time', 'null'::jsonb,
          'tirar o dia pelo conector antigo não dá erro e zera a hora');
select is(pg_temp.err($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_time":"10:00","title":"não grava"}')$$),
          '22023|invalid_card|patch.scheduled_time', 'hora em cartão sem dia é recusada');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('m1'), '{"scheduled_date":"2027-04-25","scheduled_time":"07:00"}') ->> 'scheduled_time', '07:00',
          'dia e hora juntos entram');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('b'), pg_temp.cid('m1'), '{"scheduled_time":"11:00"}')$$,
                 'P0002', 'card_not_found', 'b não muda a hora do a pelo conector');
reset role;
select is((select title from public.content_cards where id = pg_temp.cid('m1')), 'Outro', 'o update recusado não gravou nada');

-- apagar o original não mexe nos outros
delete from public.content_cards where id = pg_temp.cid('m1');
select is((select count(*)::int from public.content_cards where version_of = pg_temp.cid('m1')), 2, 'as versões continuam ligadas entre si');

-- ===== 5) limite de 2000: cópias entram todas ou nenhuma =====
insert into public.content_cards (user_id, title, platform)
select (select id from _u where k = 'lim'), 'n' || g, 'x' from generate_series(1, 1997) g;
set local role authenticated;
select pg_temp.as_user('lim');
select throws_ok($$insert into public.content_cards (title, platform) select 'copia', 'x' from generate_series(1, 5)$$,
                 'P0001', 'card_limit_reached', '5 cópias a 3 do limite são recusadas');
select is((select count(*)::int from public.content_cards where title = 'copia'), 0, 'e não entra nenhuma');
reset role;

select * from finish();
rollback;
