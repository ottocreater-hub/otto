-- Leva C: séries, modelos de roteiro e resultado do post. Usuários @example.test. pnpm db:test
begin;
select plan(73);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b','lim','conc']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@series.example.test', '{}', '{}', now(), now()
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
insert into _t select 'a', public.create_api_token('sr a') ->> 'token';
select pg_temp.as_user('b');
insert into _t select 'b', public.create_api_token('sr b') ->> 'token';
reset role;

-- ===== 1) estrutura e privilégios =====
select ok((select relrowsecurity from pg_class where oid = 'public.script_templates'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.content_series'::regclass), 'RLS ligado nas duas tabelas novas');
select is((select string_agg(tablename || ':' || cmd, ',' order by tablename, cmd) from pg_policies
            where schemaname = 'public' and tablename in ('script_templates','content_series') and permissive = 'PERMISSIVE'),
          'content_series:DELETE,content_series:INSERT,content_series:SELECT,content_series:UPDATE,script_templates:DELETE,script_templates:INSERT,script_templates:SELECT,script_templates:UPDATE',
          'quatro políticas em cada uma');
select ok(not exists (
    select 1 from unnest(array['anon','service_role']) r, unnest(array['public.script_templates','public.content_series']) t
     where has_table_privilege(r, t, 'select,insert,update,delete,truncate,references,trigger')
        or has_any_column_privilege(r, t, 'select,insert,update,references')), 'anon e service_role sem nenhum privilégio');
select ok(not has_table_privilege('authenticated', 'public.script_templates', 'truncate,references,trigger')
      and not has_table_privilege('authenticated', 'public.content_series', 'truncate,references,trigger'),
      'authenticated sem truncate, references ou trigger');
select ok(not exists (
    select 1 from unnest(array['public.script_templates','public.content_series']) t, unnest(array['id','user_id','created_at','updated_at']) c
     where has_column_privilege('authenticated', t, c, 'insert,update')), 'id, dono e datas não são graváveis');
select ok((select bool_and(has_column_privilege('authenticated', 'public.content_cards', c, 'insert')
                       and has_column_privilege('authenticated', 'public.content_cards', c, 'update'))
             from unnest(array['result_url','result_views','result_likes','result_comments','result_saves','result_followers']) c),
          'resultado: insere e atualiza');
select ok((select bool_and(has_column_privilege('authenticated', 'public.content_cards', c, 'insert')
                       and not has_column_privilege('authenticated', 'public.content_cards', c, 'update'))
             from unnest(array['series_id','series_slot']) c), 'série e vaga: só na criação');
select ok(has_column_privilege('authenticated', 'public.content_cards', 'template_ref', 'insert')
      and has_column_privilege('authenticated', 'public.content_cards', 'template_ref', 'update'), 'modelo: insere e troca');
select ok(not exists (
    select 1 from unnest(array['anon','service_role']) r,
                  unnest(array['series_id','series_slot','template_ref','result_url','result_views','result_likes','result_comments','result_saves','result_followers']) c
     where has_column_privilege(r, 'public.content_cards', c, 'select,insert,update')), 'colunas novas fechadas para anon e service_role');
select ok(not has_function_privilege('authenticated', 'public.enforce_series_limit()', 'execute')
      and not has_function_privilege('authenticated', 'public.enforce_template_limit()', 'execute')
      and not has_function_privilege('anon', 'public.enforce_series_limit()', 'execute')
      and not has_function_privilege('anon', 'public.enforce_template_limit()', 'execute'), 'funções de limite não são chamáveis');

-- ===== 2) modelos e séries: formatos =====
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$insert into public.script_templates (name, hook, script) values ('Modelo A', 'gancho do modelo', 'roteiro do modelo')$$, 'a cria modelo');
insert into _c select 'tpl', id from public.script_templates where name = 'Modelo A';
select lives_ok($$insert into public.content_series (name, platform, weekdays, scheduled_time, template_ref)
                  values ('Série A', 'tiktok', '{2,4}', '18:00', 'own:' || pg_temp.cid('tpl'))$$, 'a cria série');
insert into _c select 'ser', id from public.content_series where name = 'Série A';
select lives_ok($$update public.content_series set template_ref = 'ready:before-after' where id = pg_temp.cid('ser')$$, 'modelo pronto é aceito');
select throws_ok($$insert into public.content_series (name, platform, weekdays) values ('   ', 'x', '{1}')$$, '23514', null, 'nome em branco é recusado');
select throws_ok($$insert into public.content_series (name, platform, weekdays) values ('s', 'x', '{}')$$, '23514', null, 'sem dia da semana é recusada');
select throws_ok($$insert into public.content_series (name, platform, weekdays) values ('s', 'x', '{0}')$$, '23514', null, 'dia 0 é recusado');
select throws_ok($$insert into public.content_series (name, platform, weekdays) values ('s', 'x', '{8}')$$, '23514', null, 'dia 8 é recusado');
select throws_ok($$insert into public.content_series (name, platform, weekdays, scheduled_time) values ('s', 'x', '{1}', '24:00')$$, '23514', null, 'hora 24:00 é recusada');
select throws_ok($$update public.content_series set template_ref = 'http://x' where id = pg_temp.cid('ser')$$, '23514', null, 'template_ref fora do formato é recusado');
select throws_ok($$insert into public.script_templates (name, hook) values ('h', repeat('x', 501))$$, '23514', null, 'gancho longo demais é recusado');

-- ===== 3) isolamento =====
select pg_temp.as_user('b');
select is((select count(*)::int from public.script_templates) + (select count(*)::int from public.content_series), 0, 'b não vê modelo nem série do a');
select is(pg_temp.rows($$update public.script_templates set name = 'x' where id = pg_temp.cid('tpl')$$)
        + pg_temp.rows($$update public.content_series set name = 'x' where id = pg_temp.cid('ser')$$)
        + pg_temp.rows($$delete from public.script_templates where id = pg_temp.cid('tpl')$$)
        + pg_temp.rows($$delete from public.content_series where id = pg_temp.cid('ser')$$), 0, 'b não altera nem apaga');
select throws_ok($$insert into public.content_series (user_id, name, platform, weekdays) values (gen_random_uuid(), 's', 'x', '{1}')$$,
                 '42501', null, 'não dá para escolher o dono');
select throws_ok($$insert into public.content_cards (title, platform, series_id, series_slot) values ('intruso', 'x', pg_temp.cid('ser'), '2027-01-05')$$,
                 '23503', null, 'ligar cartão à série alheia falha');
reset role;
set local role anon;
select throws_ok($$select * from public.content_series$$, '42501', null, 'anon não lê séries');
select throws_ok($$select * from public.script_templates$$, '42501', null, 'anon não lê modelos');

-- ===== 4) vaga da série: a semana pode ser criada de novo sem duplicar nem sobrescrever =====
reset role;
set local role authenticated;
select pg_temp.as_user('a');
create function pg_temp.week() returns int language plpgsql as $$
declare n int;
begin
  insert into public.content_cards (title, platform, scheduled_date, scheduled_time, series_id, series_slot, template_ref, hook)
  select 'Série A · ' || d, 'tiktok', d, '18:00', pg_temp.cid('ser'), d, 'ready:steps', 'gancho'
    from unnest(array['2026-12-29','2026-12-31']::date[]) d
  on conflict (user_id, series_id, series_slot) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
select is(pg_temp.week(), 2, 'a semana cria os dois cartões');
-- a pessoa edita um e muda de dia
update public.content_cards set title = 'Meu título', hook = 'meu gancho', scheduled_date = '2027-01-02', scheduled_time = '09:00',
       status = 'script' where series_slot = '2026-12-29';
select is(pg_temp.week(), 0, 'a mesma semana de novo não cria nada');
select is((select title || '|' || hook || '|' || scheduled_date || '|' || scheduled_time || '|' || status from public.content_cards where series_slot = '2026-12-29'),
          'Meu título|meu gancho|2027-01-02|09:00|script', 'e não sobrescreve o cartão editado, que segue dono da vaga');
delete from public.content_cards where series_slot = '2026-12-31';
select is(pg_temp.week(), 1, 'cartão apagado libera a vaga');
select throws_ok($$insert into public.content_cards (title, platform, series_id, series_slot) values ('dup', 'x', pg_temp.cid('ser'), '2026-12-31')$$,
                 '23505', null, 'sem "ignorar", a vaga repetida é recusada');
select throws_ok($$insert into public.content_cards (title, platform, series_id) values ('sem vaga', 'x', pg_temp.cid('ser'))$$,
                 '23514', null, 'série sem vaga é recusada');
select throws_ok($$update public.content_cards set series_id = null where series_slot = '2026-12-31'$$, '42501', null, 'série não muda depois');
select throws_ok($$update public.content_cards set series_slot = '2027-02-01' where series_slot = '2026-12-31'$$, '42501', null, 'vaga não muda depois');
select lives_ok($$update public.content_cards set template_ref = 'ready:myth', hook = 'outro', script = 'outro' where series_slot = '2026-12-31'$$,
                'trocar o modelo de um cartão que já existe');
select throws_ok($$update public.content_cards set template_ref = 'qualquer' where series_slot = '2026-12-31'$$, '23514', null, 'fora do formato é recusado');
update public.content_cards set template_ref = 'ready:steps', hook = 'gancho' where series_slot = '2026-12-31';
select is(pg_temp.err($$select public.mcp_update_card(pg_temp.tok('a'), (select id from public.content_cards where series_slot = '2026-12-31'), '{"template_ref":null}')$$),
          '22023|invalid_card|patch.template_ref', 'no conector o modelo é só leitura');

-- ===== 5) resultado do post =====
insert into public.content_cards (title, platform, status) values ('Publicado', 'youtube', 'published');
insert into _c select 'pub', id from public.content_cards where title = 'Publicado';
select is((select num_nulls(result_url, result_views, result_likes, result_comments, result_saves, result_followers)
             from public.content_cards where id = pg_temp.cid('pub')), 6, 'sem resultado, tudo nulo');
select lives_ok($$update public.content_cards set result_url = 'https://youtu.be/abc?x=1', result_views = 0, result_likes = 1000000000000 where id = pg_temp.cid('pub')$$,
                'link https, zero e o teto entram');
select is((select result_views || '|' || result_likes || '|' || coalesce(result_saves::text, 'nulo') from public.content_cards where id = pg_temp.cid('pub')),
          '0|1000000000000|nulo', 'zero é zero, não informado segue nulo');
select throws_ok($$update public.content_cards set result_url = 'http://youtu.be/abc' where id = pg_temp.cid('pub')$$, '23514', null, 'http:// é recusado');
select throws_ok($$update public.content_cards set result_url = 'javascript:alert(1)' where id = pg_temp.cid('pub')$$, '23514', null, 'javascript: é recusado');
select throws_ok($$update public.content_cards set result_url = 'https://a.com/com espaço' where id = pg_temp.cid('pub')$$, '23514', null, 'espaço no link é recusado');
select throws_ok($$update public.content_cards set result_url = E'https://a.com/\nx' where id = pg_temp.cid('pub')$$, '23514', null, 'quebra de linha no link é recusada');
select throws_ok($$update public.content_cards set result_url = 'https://a.com/' || repeat('a', 2000) where id = pg_temp.cid('pub')$$, '23514', null, 'link longo demais é recusado');
select throws_ok($$update public.content_cards set result_views = -1 where id = pg_temp.cid('pub')$$, '23514', null, 'negativo é recusado');
select throws_ok($$update public.content_cards set result_followers = 1000000000001 where id = pg_temp.cid('pub')$$, '23514', null, 'acima do teto é recusado');

-- ===== 6) apagar série e modelo mantém os cartões =====
delete from public.script_templates where id = pg_temp.cid('tpl');
select is((select count(*)::int from public.content_cards where template_ref = 'ready:steps' and hook <> ''), 2, 'apagar modelo não mexe nos cartões');
select lives_ok($$delete from public.content_series where id = pg_temp.cid('ser')$$, 'a apaga a série com cartões ligados');
select is((select count(*)::int || '|' || count(series_id)::int || '|' || count(series_slot)::int from public.content_cards where template_ref = 'ready:steps'),
          '2|0|2', 'os cartões ficam, soltos da série');

-- ===== 7) conector =====
insert into public.content_series (name, platform, weekdays) values ('Série MCP', 'x', '{1,7}');
insert into _c select 'ser2', id from public.content_series where name = 'Série MCP';
insert into public.content_cards (title, platform, scheduled_date, scheduled_time, series_id, series_slot, template_ref, version_of)
values ('Da série', 'x', '2027-01-04', '11:00', pg_temp.cid('ser2'), '2027-01-04', 'ready:list', pg_temp.cid('pub'));
insert into _c select 'sc', id from public.content_cards where title = 'Da série';
select is((select concat_ws('|', e ->> 'series_name', e ->> 'series_id' = pg_temp.cid('ser2')::text, e ->> 'template_ref', e ->> 'scheduled_time',
                            e ->> 'version_of' = pg_temp.cid('pub')::text)
             from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e where e ->> 'id' = pg_temp.cid('sc')::text),
          'Série MCP|t|ready:list|11:00|t', 'list_cards traz série e modelo, sem perder hora e versão');
select ok((select bool_and(e ? 'series_name' and e ? 'result_url' and e ? 'result_views' and e ? 'result_likes' and e ? 'result_comments'
                           and e ? 'result_saves' and e ? 'result_followers' and e ? 'images')
             from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e), 'todo cartão da lista tem os campos novos');
select is((select e -> 'result_views' from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) e where e ->> 'id' = pg_temp.cid('sc')::text),
          'null'::jsonb, 'não informado sai como null, não zero');
select is((select concat_ws('|', r ->> 'result_url', r ->> 'result_views', r ->> 'result_likes', r ->> 'result_comments', r ->> 'result_saves', r ->> 'result_followers')
             from public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('sc'),
               '{"result_url":"https://x.com/p/1","result_views":12300,"result_likes":0,"result_comments":3,"result_saves":4,"result_followers":5}') r),
          'https://x.com/p/1|12300|0|3|4|5', 'update_card grava os resultados, inclusive zero');
select is((select concat_ws('|', r -> 'result_views', r -> 'result_likes', r -> 'result_saves', r ->> 'result_url')
             from public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('sc'), '{"result_views":null}') r),
          'null|0|4|https://x.com/p/1', 'null limpa e o ausente não mexe');
select is(public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('sc'), '{"result_url":null}') -> 'result_url', 'null'::jsonb, 'link sai com null');
select is((select string_agg(pg_temp.err(format('select public.mcp_update_card(pg_temp.tok(''a''), pg_temp.cid(''sc''), %L)', p)), ' ')
             from unnest(array['{"result_views":-1}','{"result_views":1.5}','{"result_views":"10"}','{"result_views":1000000000001}',
                               '{"result_views":1e30}','{"result_likes":true}']) p),
          '22023|invalid_card|patch.result_views 22023|invalid_card|patch.result_views 22023|invalid_card|patch.result_views 22023|invalid_card|patch.result_views 22023|invalid_card|patch.result_views 22023|invalid_card|patch.result_likes',
          'número negativo, quebrado, texto, gigante ou booleano é recusado');
select is((select string_agg(pg_temp.err(format('select public.mcp_update_card(pg_temp.tok(''a''), pg_temp.cid(''sc''), %L)', p)), ' ')
             from unnest(array['{"result_url":"http://a.com"}','{"result_url":"javascript:alert(1)"}','{"result_url":"https://a.com/a b"}','{"result_url":""}']) p),
          rtrim(repeat('22023|invalid_card|patch.result_url ', 4)), 'link inválido é recusado');
select is(pg_temp.err($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x","result_views":1}]')$$),
          '22023|invalid_card|cards[0].result_views', 'create não aceita resultado');
select is(pg_temp.err($$select public.mcp_update_card(pg_temp.tok('a'), pg_temp.cid('sc'), '{"series_id":null}')$$),
          '22023|invalid_card|patch.series_id', 'o conector não mexe na série');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('b'), pg_temp.cid('sc'), '{"result_views":9}')$$,
                 'P0002', 'card_not_found', 'b não grava resultado no cartão do a');
select is(public.mcp_list_cards(pg_temp.tok('b')), '[]'::jsonb, 'b não vê os cartões nem os nomes de série do a');

-- ===== 8) limites: 50 modelos e 20 séries =====
select pg_temp.as_user('lim');
select lives_ok($$insert into public.script_templates (name) select 'm' || g from generate_series(1, 49) g$$, '49 modelos');
select throws_ok($$insert into public.script_templates (name) values ('50'), ('51')$$, 'P0001', 'template_limit_reached', 'dois a 1 do limite: recusados');
select is((select count(*)::int from public.script_templates), 49, 'e não entra nenhum');
select lives_ok($$insert into public.script_templates (name) values ('50')$$, 'o 50º entra');
select throws_ok($$insert into public.script_templates (name) values ('51')$$, 'P0001', 'template_limit_reached', 'o 51º não');
select lives_ok($$insert into public.content_series (name, platform, weekdays) select 's' || g, 'x', '{1}' from generate_series(1, 20) g$$, '20 séries');
select throws_ok($$insert into public.content_series (name, platform, weekdays) values ('21', 'x', '{1}')$$, 'P0001', 'series_limit_reached', 'a 21ª não');
delete from public.content_series where name = 's1';
select lives_ok($$insert into public.content_series (name, platform, weekdays) values ('21', 'x', '{1}')$$, 'apagou uma, cabe outra');
reset role;

-- ===== 9) apagar a conta leva tudo, mesmo com cartão ligado à série =====
select lives_ok($$delete from auth.users where id = (select id from _u where k = 'a')$$, 'apagar a conta funciona');
select is((select count(*)::int from public.content_cards where id = pg_temp.cid('sc'))
        + (select count(*)::int from public.content_series where id = pg_temp.cid('ser2')), 0, 'sem sobras');

-- ===== 10) o nome da série nunca vem de outra pessoa, nem se a chave estrangeira faltasse (tudo desfeito no rollback) =====
set local role authenticated;
select pg_temp.as_user('b');
insert into public.content_cards (title, platform) values ('Do b', 'x');
reset role;
alter table public.content_cards drop constraint content_cards_series_fk;
update public.content_cards set series_id = (select id from public.content_series where user_id = (select id from _u where k = 'lim') limit 1),
       series_slot = '2027-01-04' where title = 'Do b' and user_id = (select id from _u where k = 'b');
select is((select e -> 'series_name' from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('b'))) e), 'null'::jsonb,
          'série de outra pessoa sai sem nome');

select * from finish();
rollback;
