-- Plataforma de criadores (Júlia): content_cards, api_tokens e as funções mcp_*. Não supõe banco vazio:
-- usa usuários próprios (@example.test) e conta só as linhas deles. Rodar: pnpm db:test
begin;
select plan(103);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b','lim','rate','li']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@creators.example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
create temp table _t (k text primary key, id uuid, token text);
grant select, insert, update on _t to authenticated, anon;
create temp table _c (k text primary key, id uuid);
grant select, insert on _c to authenticated, anon;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated, anon;
create function pg_temp.tok(p_k text) returns text language sql as $$ select token from _t where k = p_k $$;
grant execute on function pg_temp.tok(text) to authenticated, anon;

create function pg_temp.upd_title(p_old text, p_new text) returns int language plpgsql as $$
declare n int; begin update public.content_cards set title = p_new where title = p_old; get diagnostics n = row_count; return n; end $$;
create function pg_temp.del_title(p_old text) returns int language plpgsql as $$
declare n int; begin delete from public.content_cards where title = p_old; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.upd_title(text,text), pg_temp.del_title(text) to authenticated, anon;

-- ===== 1) estrutura, RLS e privilégios =====
select ok((select relrowsecurity from pg_class where oid = 'public.content_cards'::regclass), 'content_cards tem RLS ligado');
select ok((select relrowsecurity from pg_class where oid = 'public.api_tokens'::regclass), 'api_tokens tem RLS ligado');
select ok(not has_table_privilege('anon', 'public.content_cards', 'select,insert,update,delete')
      and not has_table_privilege('service_role', 'public.content_cards', 'select,insert,update,delete')
      and not has_table_privilege('anon', 'public.api_tokens', 'select,insert,update,delete')
      and not has_table_privilege('service_role', 'public.api_tokens', 'select,insert,update,delete'),
      'anon e service_role sem acesso às duas tabelas');
select ok(not has_table_privilege('authenticated', 'public.content_cards', 'truncate,references,trigger')
      and not has_table_privilege('authenticated', 'public.api_tokens', 'insert,update,delete,truncate'),
      'authenticated: sem truncate/references/trigger em cartões e sem escrita direta em tokens');
select ok(not has_column_privilege('authenticated', 'public.api_tokens', 'token_hash', 'select')
      and has_column_privilege('authenticated', 'public.api_tokens', 'prefix', 'select'),
      'authenticated lê o prefixo do token mas nunca o hash');
select ok(not has_column_privilege('authenticated', 'public.content_cards', 'user_id', 'update')
      and not has_column_privilege('authenticated', 'public.content_cards', 'source', 'update')
      and not has_column_privilege('authenticated', 'public.content_cards', 'source', 'insert')
      and not has_column_privilege('authenticated', 'public.content_cards', 'id', 'update'),
      'authenticated não altera user_id, source nem id do cartão');
select ok(has_function_privilege('anon', 'public.mcp_create_cards(text,jsonb)', 'execute')
      and has_function_privilege('anon', 'public.mcp_update_card(text,uuid,jsonb)', 'execute')
      and has_function_privilege('anon', 'public.mcp_list_cards(text,text,text,date,date,int)', 'execute')
      and has_function_privilege('anon', 'public.mcp_whoami(text)', 'execute'),
      'anon executa as 4 ferramentas mcp_*');
select ok(not has_function_privilege('anon', 'public.create_api_token(text)', 'execute')
      and not has_function_privilege('anon', 'public.revoke_api_token(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.create_api_token(text)', 'execute')
      and not has_function_privilege('service_role', 'public.create_api_token(text)', 'execute'),
      'só authenticated cria e revoga tokens');
select ok(not has_function_privilege('anon', 'public.mcp_auth(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.mcp_auth(text)', 'execute')
      and not has_function_privilege('anon', 'public.mcp_parse_card(jsonb,text,boolean)', 'execute')
      and not has_function_privilege('anon', 'public.enforce_card_limit()', 'execute'),
      'funções internas (mcp_auth, mcp_parse_card, enforce_card_limit) não são executáveis pela API');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('create_api_token','revoke_api_token','mcp_auth','mcp_whoami','mcp_list_cards',
                              'mcp_create_cards','mcp_update_card','enforce_card_limit')
            and not (p.prosecdef and 'search_path=""' = any (p.proconfig))), 0,
          'todas as funções com poder são security definer com search_path vazio');
select is((select count(*)::int from pg_proc where proname like 'mcp\_%' and proname like '%delete%'), 0,
          'o conector não tem ferramenta de apagar');

-- ===== 2) tokens =====
set local role authenticated;
select pg_temp.as_user('a');
insert into _t select 'a', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('Claude Desktop') as r) s;
reset role;
select ok(pg_temp.tok('a') ~ '^otto_[0-9a-f]{64}$', 'token novo: otto_ + 64 hex');
select is((select count(*)::int from public.api_tokens t join _u on _u.id = t.user_id where _u.k = 'a'
            and t.token_hash = sha256(convert_to(pg_temp.tok('a'), 'UTF8'))), 1, 'guarda o sha256 do token');
select is((select prefix from public.api_tokens where id = (select id from _t where k = 'a')), left(pg_temp.tok('a'), 13), 'guarda só o prefixo para reconhecer');
select is((select count(*)::int from public.api_tokens t where t.prefix = pg_temp.tok('a') or t.name = pg_temp.tok('a')), 0, 'o token em claro não está em nenhuma coluna');

set local role authenticated;
select pg_temp.as_user('b');
insert into _t select 'b', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('Claude Code') as r) s;
select is((select count(*)::int from public.api_tokens), 1, 'b vê só o token dele');
select throws_ok($$select token_hash from public.api_tokens$$, '42501', null, 'b não lê token_hash');
select throws_ok($$insert into public.api_tokens (name, token_hash, prefix) values ('x', sha256('x'::bytea), 'otto_12345678')$$, '42501', null, 'b não insere token direto');
select throws_ok($$update public.api_tokens set revoked_at = null$$, '42501', null, 'b não altera token direto');
select throws_ok($$select public.create_api_token('   ')$$, '22023', 'invalid_name', 'nome vazio é recusado');
select throws_ok($$select public.create_api_token(repeat('x', 61))$$, '22023', 'invalid_name', 'nome com 61 caracteres é recusado');
select is(public.revoke_api_token((select id from _t where k = 'a')), false, 'b não revoga o token do a');
reset role;
select is((select revoked_at is null from public.api_tokens where id = (select id from _t where k = 'a')), true, 'o token do a continua ativo');

set local role anon;
select throws_ok($$select public.create_api_token('x')$$, '42501', null, 'anon não cria token');
select throws_ok($$select * from public.api_tokens$$, '42501', null, 'anon não lê api_tokens');
select throws_ok($$select * from public.content_cards$$, '42501', null, 'anon não lê content_cards');
reset role;

-- limite de 10 tokens ativos
set local role authenticated;
select pg_temp.as_user('lim');
select lives_ok($$select public.create_api_token('t' || g) from generate_series(1, 10) g$$, '10 tokens ativos são permitidos');
select throws_ok($$select public.create_api_token('11')$$, 'P0001', 'token_limit_reached', 'o 11º token ativo é recusado');
select is(public.revoke_api_token((select id from public.api_tokens order by created_at limit 1)), true, 'revogar libera uma vaga');
select lives_ok($$select public.create_api_token('de novo')$$, 'volta a criar depois de revogar');
reset role;

-- ===== 3) cartões: RLS pela web =====
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$insert into public.content_cards (title, platform, hook) values ('Ideia do A', 'tiktok', 'gancho')$$, 'a cria cartão (user_id vem do login)');
select is((select source from public.content_cards where title = 'Ideia do A'), 'web', 'cartão da web nasce com source web');
select is((select status::text from public.content_cards where title = 'Ideia do A'), 'idea', 'status padrão: idea');
select throws_ok($$insert into public.content_cards (title, platform) values ('', 'x')$$, '23514', null, 'título vazio é recusado');
select throws_ok($$insert into public.content_cards (title, platform, status) values ('t', 'x', 'idea'), ('t2', 'x', 'foo')$$, '22P02', null, 'status fora da lista é recusado');
select throws_ok($$insert into public.content_cards (title, platform) values ('t', 'facebook')$$, '22P02', null, 'rede fora da lista é recusada');
select throws_ok($$insert into public.content_cards (title, platform, hook) values ('t', 'x', repeat('h', 501))$$, '23514', null, 'gancho com 501 caracteres é recusado');
select throws_ok($$insert into public.content_cards (user_id, title, platform) select id, 'invadido', 'x' from _u where k = 'b'$$, '42501', null, 'a não cria cartão em nome do b');
select throws_ok($$insert into public.content_cards (title, platform, source) values ('t', 'x', 'mcp')$$, '42501', null, 'a não se passa pelo MCP (source)');
reset role;

set local role authenticated;
select pg_temp.as_user('b');
select is((select count(*)::int from public.content_cards where title = 'Ideia do A'), 0, 'b não vê o cartão do a');
select is(pg_temp.upd_title('Ideia do A', 'hack'), 0, 'b não altera o cartão do a');
select is(pg_temp.del_title('Ideia do A'), 0, 'b não apaga o cartão do a');
reset role;
select is((select title from public.content_cards c join _u on _u.id = c.user_id where _u.k = 'a' and c.title like 'Ideia%'), 'Ideia do A', 'o cartão do a segue intacto');

set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$update public.content_cards set status = 'script', scheduled_date = '2027-01-10' where title = 'Ideia do A'$$, 'a move o cartão de status e data');
select throws_ok($$update public.content_cards set user_id = (select id from _u where k = 'b')$$, '42501', null, 'a não passa o cartão para o b');
select is(pg_temp.del_title('Ideia do A'), 1, 'a apaga o próprio cartão');
reset role;

-- teto de 2000 cartões
insert into public.content_cards (user_id, title, platform)
select id, 'c' || g, 'x' from _u, generate_series(1, 2000) g where k = 'lim';
select throws_ok($$insert into public.content_cards (user_id, title, platform) select id, 'extra', 'x' from _u where k = 'lim'$$,
                 'P0001', 'card_limit_reached', 'o cartão 2001 é recusado');

-- ===== 4) conector MCP =====
set local role anon;
select is((public.mcp_whoami(pg_temp.tok('a')))->>'ok', 'true', 'whoami com token válido');
select throws_ok($$select public.mcp_whoami(null)$$, '28000', 'invalid_token', 'token nulo: invalid_token');
select throws_ok($$select public.mcp_whoami('otto_abc')$$, '28000', 'invalid_token', 'token mal formado: invalid_token');
select throws_ok($$select public.mcp_whoami('otto_' || repeat('0', 64))$$, '28000', 'invalid_token', 'token desconhecido: invalid_token');
select throws_ok($$select public.mcp_list_cards('x')$$, '28000', 'invalid_token', 'list sem token válido');
select throws_ok($$select public.mcp_create_cards('x', '[]')$$, '28000', 'invalid_token', 'create sem token válido');
select throws_ok($$select public.mcp_update_card('x', gen_random_uuid(), '{}')$$, '28000', 'invalid_token', 'update sem token válido');

-- criar a semana inteira (3 cartões) com o token do a
insert into _c select 'c' || ((r->>'title')::text), (r->>'id')::uuid
from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('a'), $j$[
  {"title":"Seg: bastidores","platform":"tiktok","scheduled_date":"2027-01-11","hook":"3 erros","script":"roteiro"},
  {"title":"Qua: tutorial","platform":"youtube","status":"script","scheduled_date":"2027-01-13","caption":"legenda","notes":"n"},
  {"title":"Sex: thread","platform":"x"}]$j$::jsonb)) r;
reset role;
select is((select count(*)::int from _c), 3, 'create devolve os 3 cartões criados');
select is((select count(*)::int from public.content_cards c join _u on _u.id = c.user_id where _u.k = 'a' and c.source = 'mcp'), 3, 'os 3 ficam no usuário dono do token, com source mcp');
select is((select status::text || '/' || coalesce(scheduled_date::text, '-') from public.content_cards where id = (select id from _c where k = 'cSex: thread')), 'idea/-', 'sem status e sem data: idea e fora do calendário');
select is((select scheduled_date::text from public.content_cards where id = (select id from _c where k = 'cQua: tutorial')), '2027-01-13', 'a data é gravada');

set local role anon;
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'))), 3, 'list do a: 3 cartões');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('b'))), 0, 'list do b: não vê os do a');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), 'script')), 1, 'filtro por status');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), null, 'x')), 1, 'filtro por rede');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), null, null, '2027-01-12', '2027-01-31')), 1, 'filtro por intervalo de datas');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('a'), null, null, null, null, 2)), 2, 'limite de itens');
select throws_ok($$select public.mcp_list_cards(pg_temp.tok('a'), 'foo')$$, '22023', 'invalid_filter', 'status inválido no filtro');
select ok((public.mcp_list_cards(pg_temp.tok('a')) -> 0) ? 'user_id' = false, 'o JSON do cartão não expõe user_id');

-- mover de status e de data
select is((public.mcp_update_card(pg_temp.tok('a'), (select id from _c where k = 'cSeg: bastidores'), '{"status":"recording","scheduled_date":"2027-01-12"}'))->>'status', 'recording', 'update move de status');
select is((public.mcp_update_card(pg_temp.tok('a'), (select id from _c where k = 'cSeg: bastidores'), '{"scheduled_date":null}'))->>'scheduled_date', null, 'scheduled_date null tira do calendário');
select is((public.mcp_update_card(pg_temp.tok('a'), (select id from _c where k = 'cQua: tutorial'), '{"title":"Qua: tutorial v2"}'))->>'script', '', 'update só muda o que veio no patch');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('b'), (select id from _c where k = 'cQua: tutorial'), '{"title":"hack"}')$$, 'P0002', 'card_not_found', 'o token do b não altera cartão do a');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), gen_random_uuid(), '{"title":"x"}')$$, 'P0002', 'card_not_found', 'cartão inexistente');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), (select id from _c limit 1), '{}')$$, '22023', 'invalid_card', 'patch vazio');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), (select id from _c limit 1), '{"user_id":"x"}')$$, '22023', 'invalid_card', 'chave desconhecida (user_id) é recusada');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), (select id from _c limit 1), '{"status":"done"}')$$, '22023', 'invalid_card', 'status inválido');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), (select id from _c limit 1), '{"scheduled_date":"2027-02-30"}')$$, '22023', 'invalid_card', 'data impossível');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), (select id from _c limit 1), '{"title":"   "}')$$, '22023', 'invalid_card', 'título só com espaços');

-- validação do create
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[]')$$, '22023', 'invalid_card', 'lista vazia');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '{"title":"x"}')$$, '22023', 'invalid_card', 'não é lista');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), (select jsonb_agg(jsonb_build_object('title','t','platform','x')) from generate_series(1, 51)))$$, '22023', 'invalid_card', 'mais de 50 cartões');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"sem rede"}]')$$, '22023', 'invalid_card', 'sem platform');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"t","platform":"x","script":123}]')$$, '22023', 'invalid_card', 'tipo errado em script');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), jsonb_build_array(jsonb_build_object('title','t','platform','x','hook',repeat('h',501))))$$, '22023', 'invalid_card', 'gancho acima de 500');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"ok1","platform":"x"},{"title":"ruim","platform":"orkut"}]')$$, '22023', 'invalid_card', 'um cartão inválido derruba o lote');
reset role;
select is((select count(*)::int from public.content_cards where title in ('ok1','ruim')), 0, 'lote com erro não cria nenhum cartão (tudo ou nada)');
select is((select count(*)::int from public.content_cards where title like 'Seg:%'), 1, 'sem duplicar cartões no teste');

-- mover de coluna manda o cartão para o fim da nova coluna
select ok((select position from public.content_cards where id = (select id from _c where k = 'cSeg: bastidores'))
        > (select position from public.content_cards where id = (select id from _c where k = 'cQua: tutorial')),
        'mudou de coluna: vai para o fim da nova coluna');

-- ===== 5) token revogado, last_used_at e teto por hora =====
select isnt((select last_used_at from public.api_tokens where id = (select id from _t where k = 'a')), null, 'o uso do token marca last_used_at');
set local role authenticated;
select pg_temp.as_user('a');
select is(public.revoke_api_token((select id from _t where k = 'a')), true, 'a revoga o próprio token');
select is(public.revoke_api_token((select id from _t where k = 'a')), false, 'revogar de novo devolve false');
reset role;
set local role anon;
select throws_ok($$select public.mcp_list_cards(pg_temp.tok('a'))$$, '28000', 'invalid_token', 'token revogado deixa de funcionar (list)');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('a'), '[{"title":"x","platform":"x"}]')$$, '28000', 'invalid_token', 'token revogado deixa de funcionar (create)');
select throws_ok($$select public.mcp_update_card(pg_temp.tok('a'), gen_random_uuid(), '{"title":"x"}')$$, '28000', 'invalid_token', 'token revogado deixa de funcionar (update)');
reset role;

-- teto de 300 cartões por hora pelo MCP
insert into public.content_cards (user_id, title, platform, source)
select id, 'm' || g, 'x', 'mcp' from _u, generate_series(1, 295) g where k = 'rate';
set local role authenticated;
select pg_temp.as_user('rate');
insert into _t select 'rate', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('rate') as r) s;
reset role;
set local role anon;
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('rate'), (select jsonb_agg(jsonb_build_object('title','t','platform','x')) from generate_series(1, 6)))$$,
                 'P0001', 'rate_limited', 'passar de 300 cartões por hora pelo MCP é recusado');
select lives_ok($$select public.mcp_create_cards(pg_temp.tok('rate'), (select jsonb_agg(jsonb_build_object('title','t','platform','x')) from generate_series(1, 5)))$$, 'até 300 passa');
reset role;

-- ===== 6) LinkedIn como rede (migração 20261218000100) =====
set local role authenticated;
select pg_temp.as_user('li');
select lives_ok($$insert into public.content_cards (title, platform) values ('LI web', 'linkedin')$$, 'a web cria cartão do LinkedIn');
select throws_ok($$insert into public.content_cards (title, platform) values ('rede falsa', 'orkut')$$, '22P02', null, 'rede fora do enum continua recusada na web');
insert into _t select 'li', (r->>'id')::uuid, r->>'token' from (select public.create_api_token('li') as r) s;
reset role;
set local role anon;
insert into _c select 'li' || (r->>'title'), (r->>'id')::uuid
from jsonb_array_elements(public.mcp_create_cards(pg_temp.tok('li'), '[{"title":"LI mcp","platform":"linkedin"},{"title":"TT mcp","platform":"tiktok"}]'::jsonb)) r;
select is((select count(*)::int from _c where k like 'li%'), 2, 'mcp_create_cards aceita linkedin');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('li'), null, 'linkedin')), 2, 'filtro por linkedin traz os 2 (web e mcp)');
select is(jsonb_array_length(public.mcp_list_cards(pg_temp.tok('li'), null, 'tiktok')), 1, 'filtro por tiktok não mistura linkedin');
select ok((public.mcp_list_cards(pg_temp.tok('li'), null, 'linkedin') -> 0) ? 'images', 'a listagem do linkedin mantém o campo images');
select is((public.mcp_update_card(pg_temp.tok('li'), (select id from _c where k = 'liTT mcp'), '{"platform":"linkedin"}'))->>'platform', 'linkedin', 'mcp_update_card troca a rede para linkedin');
select throws_ok($$select public.mcp_list_cards(pg_temp.tok('li'), null, 'orkut')$$, '22023', 'invalid_filter', 'rede inválida no filtro continua recusada');
select throws_ok($$select public.mcp_create_cards(pg_temp.tok('li'), '[{"title":"t","platform":"linkedinn"}]')$$, '22023', 'invalid_card', 'rede quase igual a linkedin é recusada');
reset role;

select * from finish();
rollback;
