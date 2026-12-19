-- Imagens pelo MCP (Júlia): reserva por token, política `anon` do Storage só no caminho reservado, confirmação,
-- limites (10 por cartão, 60 por hora) e `images` do mcp_list_cards lendo do Storage.
-- Não supõe banco vazio: usa usuários próprios (@example.test). Rodar: pnpm db:test
begin;
select plan(69);

create temp table _u (k text primary key, id uuid not null, token text not null);
insert into _u select k, gen_random_uuid(), 'dino_' || md5('t1' || k) || md5('t2' || k)
from unnest(array['a','b','rate','lim']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@mcpimg.example.test', '{}', '{}', now(), now()
from _u;
insert into public.api_tokens (user_id, name, token_hash, prefix)
select id, 'teste', sha256(convert_to(token, 'UTF8')), left(token, 13) from _u;

-- cartões: a (a1, a2, a3), b (b1), rate (r1), lim (l1)
create temp table _c (k text primary key, id uuid not null);
insert into _c values ('a1', gen_random_uuid()), ('a2', gen_random_uuid()), ('a3', gen_random_uuid()), ('a5', gen_random_uuid()),
                      ('b1', gen_random_uuid()), ('r1', gen_random_uuid()), ('l1', gen_random_uuid());
grant select on _c to authenticated, anon;
insert into public.content_cards (id, user_id, title, platform)
select c.id, (select id from _u where k = case left(c.k, 1) when 'a' then 'a' when 'b' then 'b' when 'r' then 'rate' else 'lim' end),
       'Cartão ' || c.k, 'tiktok'
from _c c;

create temp table _r (k text primary key, id uuid, path text);
grant select, insert on _r to authenticated, anon;

create function pg_temp.tok(p_k text) returns text language sql as $$ select token from _u where k = p_k $$;
create function pg_temp.cid(p_k text) returns uuid language sql as $$ select id from _c where k = p_k $$;
create function pg_temp.rid(p_k text) returns uuid language sql as $$ select id from _r where k = p_k $$;
create function pg_temp.rpath(p_k text) returns text language sql as $$ select path from _r where k = p_k $$;
-- Reserva e guarda id e caminho em _r (chamada como anon, como o studio faz).
create function pg_temp.reserve(p_r text, p_u text, p_c text, p_mime text, p_size bigint, p_name text default null) returns jsonb
language plpgsql as $$
declare j jsonb;
begin
  j := public.mcp_reserve_card_image(pg_temp.tok(p_u), pg_temp.cid(p_c), p_mime, p_size, p_name);
  insert into _r values (p_r, (j ->> 'id')::uuid, j ->> 'path');
  return j;
end $$;
create function pg_temp.n_select(p_path text) returns int language plpgsql as $$
declare n int; begin select count(*) into n from storage.objects where bucket_id = 'card-images' and name = p_path; return n; end $$;
create function pg_temp.n_update(p_path text) returns int language plpgsql as $$
declare n int; begin update storage.objects set metadata = '{}' where bucket_id = 'card-images' and name = p_path; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.tok(text), pg_temp.cid(text), pg_temp.rid(text), pg_temp.rpath(text),
  pg_temp.reserve(text, text, text, text, bigint, text), pg_temp.n_select(text), pg_temp.n_update(text)
  to authenticated, anon;

-- ===== 1) estrutura e privilégios =====
select ok((select relrowsecurity from pg_class where oid = 'public.mcp_image_uploads'::regclass), 'mcp_image_uploads tem RLS ligado');
select ok(not has_table_privilege('anon', 'public.mcp_image_uploads', 'select')
      and not has_table_privilege('authenticated', 'public.mcp_image_uploads', 'select')
      and not has_table_privilege('authenticated', 'public.mcp_image_uploads', 'insert')
      and not has_table_privilege('anon', 'public.mcp_image_uploads', 'insert'), 'a tabela de reservas não tem nenhum grant para anon/authenticated');
select ok(has_function_privilege('anon', 'public.mcp_reserve_card_image(text,uuid,text,bigint,text)', 'execute')
      and has_function_privilege('anon', 'public.mcp_confirm_card_image(text,uuid)', 'execute')
      and has_function_privilege('anon', 'public.mcp_image_upload_allowed(text,jsonb)', 'execute'), 'anon executa reserva, confirmação e a checagem da política');
select ok(not has_function_privilege('authenticated', 'public.mcp_image_upload_allowed(text,jsonb)', 'execute')
      and not has_function_privilege('public', 'public.mcp_image_clean_name(text)', 'execute')
      and not has_function_privilege('anon', 'public.mcp_image_clean_name(text)', 'execute'), 'a checagem da política não está aberta a mais gente; o limpador de nome é interno');
select is((select count(*)::int from pg_policy where polrelid = 'storage.objects'::regclass and 'anon'::regrole = any (polroles)
            and pg_get_expr(polqual, polrelid) ilike '%card-images%' or polrelid = 'storage.objects'::regclass and 'anon'::regrole = any (polroles)
            and pg_get_expr(polwithcheck, polrelid) ilike '%card-images%'), 1, 'só existe UMA política do anon para o bucket card-images');
select is((select polcmd::text from pg_policy where polrelid = 'storage.objects'::regclass and polname = 'card_images_obj_insert_mcp'), 'a',
          'e é de INSERT (sem select, update nem delete para anon)');
select ok((select proconfig::text from pg_proc where oid = 'public.mcp_image_upload_allowed(text,jsonb)'::regprocedure) like '%search_path=%', 'a checagem da política fixa o search_path');

-- ===== 2) reserva =====
set local role anon;
select throws_ok($$select public.mcp_reserve_card_image('dino_abc', gen_random_uuid(), 'image/png', 10)$$, '28000', 'invalid_token', 'reserva sem token válido');
select lives_ok($$select pg_temp.reserve('r1', 'a', 'a1', 'image/png', 70, 'foto.png')$$, 'a reserva uma imagem png no próprio cartão');
select matches(pg_temp.rpath('r1'), '^' || (select id from _u where k = 'a') || '/' || (select id from _c where k = 'a1') || '/[0-9]{15}-[0-9a-f]{8}\.png$',
               'o caminho nasce no banco: <user>/<cartão>/<15 dígitos>-<8 hex>.png');
select is((select (public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a5'), 'image/jpeg', 5) ->> 'path') ~ '\.jpg$'), true, 'jpeg vira .jpg');
select is((select (public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a5'), 'image/webp', 5) ->> 'path') ~ '\.webp$'), true, 'webp vira .webp');
select is((select (public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a5'), 'image/gif', 5) ->> 'path') ~ '\.gif$'), true, 'gif vira .gif');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a1'), 'image/svg+xml', 5)$$, '22023', 'invalid_image', 'svg é recusado');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a1'), null, 5)$$, '22023', 'invalid_image', 'tipo nulo é recusado');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a1'), 'image/png', 0)$$, '22023', 'invalid_image', 'tamanho 0 é recusado');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a1'), 'image/png', 10485761)$$, '22023', 'invalid_image', 'acima de 10 MB é recusado');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a1'), 'image/png', null)$$, '22023', 'invalid_image', 'tamanho nulo é recusado');
select lives_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a5'), 'image/png', 10485760)$$, 'exatamente 10 MB passa');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('b1'), 'image/png', 5)$$, 'P0002', 'card_not_found', 'o token do a não reserva no cartão do b');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), gen_random_uuid(), 'image/png', 5)$$, 'P0002', 'card_not_found', 'cartão inexistente');
reset role;
select is((select name from public.mcp_image_uploads where id = pg_temp.rid('r1')), 'foto.png', 'o nome do arquivo fica guardado');
set local role anon;
select pg_temp.reserve('n1', 'a', 'a5', 'image/png', 5, E'C:\\Users\\x\\..\\..\\segredo.png');
select pg_temp.reserve('n2', 'a', 'a5', 'image/png', 5, E'/etc/pass\x01wd');
select pg_temp.reserve('n3', 'a', 'a5', 'image/png', 5, repeat('n', 300));
select pg_temp.reserve('n4', 'a', 'a5', 'image/png', 5, '   ');
reset role;
select is((select name from public.mcp_image_uploads where id = pg_temp.rid('n1')), 'segredo.png', 'nome com pasta do Windows: fica só o último trecho');
select is((select name from public.mcp_image_uploads where id = pg_temp.rid('n2')), 'passwd', 'nome com pasta e caractere de controle: limpo');
select is((select char_length(name) from public.mcp_image_uploads where id = pg_temp.rid('n3')), 120, 'nome com 300 caracteres é cortado em 120');
select is((select name from public.mcp_image_uploads where id = pg_temp.rid('n4')), null, 'nome só com espaços vira nulo');

-- ===== 3) política do Storage: o anon só grava no caminho reservado =====
set local role anon;
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$,
                        (select id from _u where k = 'a') || '/' || (select id from _c where k = 'a1') || '/000000000000001-deadbeef.png'),
                 '42501', null, 'caminho sem reserva é recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$,
                        (select id from _u where k = 'b') || '/' || (select id from _c where k = 'b1') || '/000000000000001-deadbeef.png'),
                 '42501', null, 'caminho na pasta de outro usuário é recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/jpeg","size":70}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'caminho reservado com outro tipo é recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":71}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'caminho reservado com tamanho maior é recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","contentLength":71}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'contentLength maior que o reservado é recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png"}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'sem tamanho no metadata: recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"size":70}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'sem tipo no metadata: recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":"abc"}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'tamanho que não é número: recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('card-images', %L)$$, pg_temp.rpath('r1')),
                 '42501', null, 'sem metadata nenhum: recusado');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('outro-bucket', %L, '{"mimetype":"image/png","size":70}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'o mesmo caminho em outro bucket é recusado');
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$, pg_temp.rpath('r1')),
                'caminho reservado, tipo e tamanho certos: o anon grava');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$, pg_temp.rpath('r1')),
                 '42501', null, 'o mesmo caminho de novo (já existe) é recusado pela política');
select is(pg_temp.n_select(pg_temp.rpath('r1')), 0, 'o anon não lê o que enviou');
select is(pg_temp.n_update(pg_temp.rpath('r1')), 0, 'o anon não atualiza objeto');
reset role;
select is(pg_temp.n_select(pg_temp.rpath('r1')), 1, 'o objeto ficou gravado (visto pelo dono do banco)');

-- reserva vencida, usada, e tamanho menor que o reservado
set local role anon;
select pg_temp.reserve('exp', 'a', 'a1', 'image/png', 70);
select pg_temp.reserve('used', 'a', 'a1', 'image/png', 70);
select pg_temp.reserve('small', 'a', 'a1', 'image/png', 70);
select pg_temp.reserve('cl', 'a', 'a1', 'image/png', 70);
reset role;
update public.mcp_image_uploads set expires_at = now() - interval '1 second' where id = pg_temp.rid('exp');
update public.mcp_image_uploads set used_at = now() where id = pg_temp.rid('used');
set local role anon;
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$, pg_temp.rpath('exp')),
                 '42501', null, 'reserva vencida é recusada');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":70}')$$, pg_temp.rpath('used')),
                 '42501', null, 'reserva já usada é recusada');
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","size":10}')$$, pg_temp.rpath('small')),
                'arquivo menor que o reservado passa');
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"mimetype":"image/png","contentLength":70}')$$, pg_temp.rpath('cl')),
                'só contentLength (sem size) dentro do limite passa');
reset role;

-- ===== 4) confirmação =====
set local role anon;
select throws_ok($$select public.mcp_confirm_card_image(pg_temp.tok('b'), pg_temp.rid('r1'))$$, 'P0002', 'upload_not_found', 'o token do b não confirma reserva do a');
select throws_ok($$select public.mcp_confirm_card_image(pg_temp.tok('a'), gen_random_uuid())$$, 'P0002', 'upload_not_found', 'reserva inexistente');
select throws_ok($$select public.mcp_confirm_card_image('dino_abc', pg_temp.rid('r1'))$$, '28000', 'invalid_token', 'confirmar sem token válido');
select throws_ok($$select public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('n1'))$$, 'P0002', 'upload_missing', 'confirmar sem ter subido o arquivo');
select is((public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('r1')))::text,
          '{"name": "foto.png", "is_cover": true, "mime_type": "image/png", "size_bytes": 70}', 'confirma: devolve nome, tipo, tamanho real e capa (sem caminho)');
select is((public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('small'))) ->> 'size_bytes', '10', 'o tamanho confirmado é o real (10), não o reservado');
select is((public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('cl'))) ->> 'is_cover', 'false', 'a segunda imagem do cartão não é capa');
select is((public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('r1'))) ->> 'size_bytes', '70', 'confirmar de novo é inofensivo');
reset role;
select isnt((select used_at from public.mcp_image_uploads where id = pg_temp.rid('r1')), null, 'a confirmação marca a reserva como usada');
-- objeto com tipo diferente do reservado (só dá para existir por fora da política)
insert into storage.objects (bucket_id, name, metadata)
select 'card-images', path, '{"mimetype":"image/jpeg","size":5}' from public.mcp_image_uploads where id = pg_temp.rid('n2');
set local role anon;
select throws_ok($$select public.mcp_confirm_card_image(pg_temp.tok('a'), pg_temp.rid('n2'))$$, '22023', 'invalid_image', 'confirmar objeto com tipo diferente do reservado é recusado');
reset role;

-- ===== 5) mcp_list_cards lê as imagens do Storage =====
-- uma imagem da web (v0, sem reserva) no mesmo cartão, com nome que ordena por último
insert into storage.objects (bucket_id, name, metadata)
select 'card-images', (select id from _u where k = 'a') || '/' || (select id from _c where k = 'a1') || '/999999999999999-aaaaaaaa.webp',
       '{"mimetype":"image/webp","size":42}';
set local role anon;
select is(jsonb_array_length((select c -> 'images' from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) c where c ->> 'title' = 'Cartão a1')), 4,
          'list_cards: o cartão a1 mostra as 4 imagens do Storage (3 pelo MCP + 1 da web)');
select is((select (c -> 'images' -> 0)::text from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) c where c ->> 'title' = 'Cartão a1'),
          '{"name": "foto.png", "is_cover": true, "mime_type": "image/png", "size_bytes": 70}', 'a capa é a primeira por nome; o nome é o do arquivo original');
select is((select c -> 'images' -> 3 ->> 'name' from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) c where c ->> 'title' = 'Cartão a1'),
          '999999999999999-aaaaaaaa.webp', 'imagem da web (sem reserva) aparece com o nome do objeto');
select is((select count(*)::int from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) c, jsonb_array_elements(c -> 'images') i
            where i ->> 'is_cover' = 'true' and c ->> 'title' = 'Cartão a1'), 1, 'só uma imagem é capa');
select is((select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(i) k from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('a'))) c,
            jsonb_array_elements(c -> 'images') i) s), 'is_cover,mime_type,name,size_bytes', 'cada imagem tem só name, mime_type, size_bytes e is_cover (nada de caminho)');
select is((select count(*)::int from jsonb_array_elements(public.mcp_list_cards(pg_temp.tok('b'))) c, jsonb_array_elements(c -> 'images')), 0, 'o b não vê imagem nenhuma do a');
select ok(position((select id::text from _u where k = 'a') in public.mcp_list_cards(pg_temp.tok('a'))::text) = 0, 'a listagem não vaza o id do usuário (caminho)');
reset role;

-- ===== 6) tetos =====
-- 10 por cartão: 10 arquivos no Storage (a2) ou 10 reservas abertas (a3)
insert into storage.objects (bucket_id, name, metadata)
select 'card-images', (select id from _u where k = 'a') || '/' || (select id from _c where k = 'a2') || '/00000000000000' || g || '-aaaaaaaa.png', '{"mimetype":"image/png","size":1}'
from generate_series(0, 9) g;
set local role anon;
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a2'), 'image/png', 5)$$, 'P0001', 'image_limit_reached', '10 arquivos no cartão: a 11ª reserva é recusada');
select lives_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a3'), 'image/png', 5) from generate_series(1, 10)$$, '10 reservas abertas no cartão passam');
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a3'), 'image/png', 5)$$, 'P0001', 'image_limit_reached', 'a 11ª reserva aberta é recusada');
reset role;
update public.mcp_image_uploads set expires_at = now() - interval '1 second' where card_id = pg_temp.cid('a3');
set local role anon;
select lives_ok($$select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a3'), 'image/png', 5)$$, 'reservas vencidas deixam de contar');
reset role;

-- 60 reservas por hora e por usuário
insert into public.mcp_image_uploads (user_id, card_id, path, mime_type, size_bytes, used_at)
select (select id from _u where k = 'rate'), pg_temp.cid('r1'), 'rate/' || g, 'image/png', 1, now() from generate_series(1, 60) g;
set local role anon;
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('rate'), pg_temp.cid('r1'), 'image/png', 5)$$, 'P0001', 'rate_limited', 'a 61ª reserva na hora é recusada');
select lives_ok($$select public.mcp_reserve_card_image(pg_temp.tok('b'), pg_temp.cid('b1'), 'image/png', 5)$$, 'o limite é por usuário (o b não é afetado)');
reset role;
update public.mcp_image_uploads set created_at = now() - interval '61 minutes' where user_id = (select id from _u where k = 'rate');
set local role anon;
select lives_ok($$select public.mcp_reserve_card_image(pg_temp.tok('rate'), pg_temp.cid('r1'), 'image/png', 5)$$, 'passada uma hora, volta a reservar');
reset role;

select * from finish();
rollback;
