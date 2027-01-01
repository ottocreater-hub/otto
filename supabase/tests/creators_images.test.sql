-- Imagens nos cartões (Júlia): card_images, fila de limpeza, bucket `card-images`, RPCs e `images` no MCP.
-- Não supõe banco vazio: usa usuários próprios (@example.test) e conta só as linhas deles. Rodar: pnpm db:test
begin;
select plan(118);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b','q','rate','lim','conf']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@images.example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;

-- cartões (criados direto, como dono do banco): um por usuário, mais um extra do a
create temp table _c (k text primary key, id uuid not null);
grant select on _c to authenticated, anon;
insert into _c select u.k, gen_random_uuid() from _u u;
insert into _c values ('a2', gen_random_uuid()), ('a3', gen_random_uuid());
insert into public.content_cards (id, user_id, title, platform)
select c.id, (select id from _u where k = case when c.k in ('a2','a3') then 'a' else c.k end), 'Cartão ' || c.k, 'tiktok' from _c c;

-- reservas feitas pelo teste: k -> id e caminhos
create temp table _r (k text primary key, id uuid, sp text, tp text);
grant select, insert on _r to authenticated, anon;

create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
create function pg_temp.cid(p_k text) returns uuid language sql as $$ select id from _c where k = p_k $$;
create function pg_temp.uid(p_k text) returns uuid language sql as $$ select id from _u where k = p_k $$;
create function pg_temp.rid(p_k text) returns uuid language sql as $$ select id from _r where k = p_k $$;
create function pg_temp.sp(p_k text) returns text language sql as $$ select sp from _r where k = p_k $$;
create function pg_temp.tp(p_k text) returns text language sql as $$ select tp from _r where k = p_k $$;
-- reserva e guarda
create function pg_temp.reserve(p_k text, p_card text, p_mime text default 'image/jpeg', p_size bigint default 1000,
                                p_name text default 'foto.jpg') returns void language plpgsql as $$
declare v jsonb;
begin
  v := public.reserve_card_image(pg_temp.cid(p_card), p_mime, p_size, p_name, 800, 600);
  insert into _r values (p_k, (v->>'id')::uuid, v->>'storage_path', v->>'thumb_path');
end $$;
-- sobe os dois arquivos como o usuário logado (passa pela política de insert do Storage)
create function pg_temp.upload(p_k text, p_size bigint default 2000, p_mime text default 'image/jpeg',
                               p_tmime text default 'image/webp', p_tsize bigint default 300) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, metadata)
  values ('card-images', pg_temp.sp(p_k), jsonb_build_object('size', p_size, 'mimetype', p_mime)),
         ('card-images', pg_temp.tp(p_k), jsonb_build_object('size', p_tsize, 'mimetype', p_tmime));
end $$;
-- imagem pronta direto no banco (como dono), com o arquivo
create function pg_temp.seed(p_k text, p_user text, p_card text, p_size bigint default 1000, p_cover boolean default false,
                             p_status text default 'ready', p_file boolean default true) returns void language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_b text;
begin
  v_b := pg_temp.uid(p_user)::text || '/' || pg_temp.cid(p_card)::text || '/' || v_id::text;
  insert into public.card_images (id, user_id, card_id, storage_path, thumb_path, name, mime_type, size_bytes, width, height, is_cover, status)
  values (v_id, pg_temp.uid(p_user), pg_temp.cid(p_card), v_b || '.jpg', v_b || '.thumb.webp', 'seed ' || p_k, 'image/jpeg',
          p_size, 10, 10, p_cover, p_status);
  insert into _r values (p_k, v_id, v_b || '.jpg', v_b || '.thumb.webp');
  if p_file then
    insert into storage.objects (bucket_id, name, metadata)
    values ('card-images', v_b || '.jpg', jsonb_build_object('size', p_size, 'mimetype', 'image/jpeg')),
           ('card-images', v_b || '.thumb.webp', jsonb_build_object('size', 100, 'mimetype', 'image/webp'));
  end if;
end $$;
create function pg_temp.upd_objs() returns int language plpgsql as $$
declare n int; begin update storage.objects set name = name || 'x' where bucket_id = 'card-images'; get diagnostics n = row_count; return n; end $$;
create function pg_temp.del_queue(p_path text) returns int language plpgsql as $$
declare n int; begin delete from public.card_image_cleanup where path = p_path; get diagnostics n = row_count; return n; end $$;
create function pg_temp.del_queue_all() returns int language plpgsql as $$
declare n int; begin delete from public.card_image_cleanup; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.as_user(text), pg_temp.cid(text), pg_temp.uid(text), pg_temp.rid(text), pg_temp.sp(text),
  pg_temp.tp(text), pg_temp.reserve(text, text, text, bigint, text), pg_temp.upload(text, bigint, text, text, bigint),
  pg_temp.upd_objs(), pg_temp.del_queue(text), pg_temp.del_queue_all() to authenticated, anon;

-- ===== 1) estrutura, RLS e privilégios =====
select ok((select relrowsecurity from pg_class where oid = 'public.card_images'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.card_image_cleanup'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.card_image_reserve_log'::regclass),
      'card_images, card_image_cleanup e card_image_reserve_log têm RLS ligado');
select ok(not has_table_privilege('anon', 'public.card_images', 'select,insert,update,delete')
      and not has_table_privilege('service_role', 'public.card_images', 'select,insert,update,delete')
      and not has_table_privilege('anon', 'public.card_image_cleanup', 'select,insert,update,delete')
      and not has_table_privilege('service_role', 'public.card_image_cleanup', 'select,insert,update,delete')
      and not has_table_privilege('authenticated', 'public.card_image_reserve_log', 'select,insert,update,delete'),
      'anon e service_role sem acesso às tabelas; o registro de ritmo não é acessível a ninguém');
select ok(has_table_privilege('authenticated', 'public.card_images', 'select')
      and not has_table_privilege('authenticated', 'public.card_images', 'insert,update,delete,truncate'),
      'authenticated só lê card_images (escrita só por RPC)');
select ok(has_table_privilege('authenticated', 'public.card_image_cleanup', 'select,delete')
      and not has_table_privilege('authenticated', 'public.card_image_cleanup', 'insert,update,truncate'),
      'authenticated lê e apaga a fila, mas nunca insere nela');
select ok((select not public and file_size_limit = 10485760
                  and allowed_mime_types @> array['image/jpeg','image/png','image/webp','image/gif']
                  and array_length(allowed_mime_types, 1) = 4
             from storage.buckets where id = 'card-images'),
      'bucket card-images é privado, limita 10 MB e só aceita jpeg, png, webp e gif');
select is((select count(*)::int from pg_policy where polrelid = 'storage.objects'::regclass
            and polname like 'card_images_obj_%'), 4, 'o bucket tem 4 políticas (select, delete, insert da web e insert do MCP)');
select is((select count(*)::int from pg_policy where polrelid = 'storage.objects'::regclass
            and polname like 'card_images_obj_%' and polcmd in ('w', '*')), 0, 'nenhuma política de update no bucket');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('reserve_card_image','confirm_card_image','delete_card_image','set_card_cover',
                              'card_images_usage','card_image_upload_allowed','card_images_real_bytes',
                              'card_images_enqueue_cleanup')
            and not (p.prosecdef and 'search_path=""' = any (p.proconfig))), 0,
          'todas as funções novas são security definer com search_path vazio');
select ok(not has_function_privilege('anon', 'public.reserve_card_image(uuid,text,bigint,text,int,int)', 'execute')
      and not has_function_privilege('anon', 'public.confirm_card_image(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.delete_card_image(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.set_card_cover(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.card_images_usage()', 'execute')
      and not has_function_privilege('anon', 'public.card_image_upload_allowed(text)', 'execute'),
      'anon não executa nenhuma RPC nova');
select ok(has_function_privilege('authenticated', 'public.reserve_card_image(uuid,text,bigint,text,int,int)', 'execute')
      and has_function_privilege('authenticated', 'public.confirm_card_image(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.delete_card_image(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.set_card_cover(uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.card_images_usage()', 'execute')
      and not has_function_privilege('service_role', 'public.reserve_card_image(uuid,text,bigint,text,int,int)', 'execute'),
      'só authenticated executa as RPCs (service_role não)');
select ok(not has_function_privilege('authenticated', 'public.card_images_real_bytes(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.card_images_enqueue_cleanup()', 'execute'),
      'funções internas (bytes reais e trigger da fila) não são executáveis pela API');

-- ===== 2) anon e usuário sem login =====
set local role anon;
select throws_ok($$select public.reserve_card_image(gen_random_uuid(), 'image/jpeg', 1, 'x', 1, 1)$$, '42501', null, 'anon não reserva');
select throws_ok($$select * from public.card_images$$, '42501', null, 'anon não lê card_images');
select throws_ok($$select * from public.card_image_cleanup$$, '42501', null, 'anon não lê a fila');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select public.reserve_card_image(gen_random_uuid(), 'image/jpeg', 1, 'x', 1, 1)$$, '28000', 'not_authenticated', 'sem login (sem sub) não reserva');
reset role;

-- ===== 3) reserva =====
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok($$select pg_temp.reserve('x', 'a')$$, 'P0002', 'card_not_found', 'b não reserva no cartão do a');
select throws_ok($$select public.reserve_card_image(gen_random_uuid(), 'image/jpeg', 1000, 'x', 1, 1)$$, 'P0002', 'card_not_found', 'cartão que não existe');
reset role;

set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$select pg_temp.reserve('x', 'a', 'image/svg+xml')$$, '22023', 'invalid_image', 'tipo svg é recusado');
select throws_ok($$select pg_temp.reserve('x', 'a', 'image/heic')$$, '22023', 'invalid_image', 'tipo heic é recusado');
select throws_ok($$select pg_temp.reserve('x', 'a', 'image/jpeg', 0)$$, '22023', 'invalid_image', 'tamanho 0 é recusado');
select throws_ok($$select pg_temp.reserve('x', 'a', 'image/jpeg', 10485761)$$, '22023', 'invalid_image', '10 MB + 1 byte é recusado');
select throws_ok($$select public.reserve_card_image(pg_temp.cid('a'), 'image/jpeg', 1000, 'x', 0, 10)$$, '22023', 'invalid_image', 'largura 0 é recusada');
select lives_ok($$select pg_temp.reserve('a1', 'a', 'image/jpeg', 10485760)$$, '10 MB exatos são aceitos na reserva');
reset role;
select is((select status from public.card_images where id = pg_temp.rid('a1')), 'pending', 'reserva nasce pending');
select ok(pg_temp.sp('a1') ~ ('^' || pg_temp.uid('a')::text || '/' || pg_temp.cid('a')::text || '/[0-9a-f-]{36}\.jpg$')
      and pg_temp.tp('a1') ~ ('^' || pg_temp.uid('a')::text || '/' || pg_temp.cid('a')::text || '/' || pg_temp.rid('a1')::text || '\.thumb\.webp$'),
      'caminhos gerados pelo banco: <user>/<cartão>/<id>.jpg e <id>.thumb.webp');

set local role authenticated;
select pg_temp.as_user('a');
select is((select count(*)::int from public.card_images), 0, 'o dono não vê a reserva pending (a lista é só de ready)');
select lives_ok($$select pg_temp.reserve('a_name1', 'a2', 'image/png', 1000, E'foto/../x\ny\\z' || chr(8238) || '.png')$$, 'reserva com nome sujo');
select lives_ok($$select pg_temp.reserve('a_name2', 'a2', 'image/gif', 1000, repeat('n', 200))$$, 'reserva com nome longo');
select lives_ok($$select pg_temp.reserve('a_name3', 'a2', 'image/webp', 1000, E' \t\n ')$$, 'reserva com nome vazio');
reset role;
select is((select name from public.card_images where id = pg_temp.rid('a_name1')), 'foto..xyz.png', 'nome sem barras, quebra de linha, contrabarra nem direção de texto');
select is((select char_length(name) from public.card_images where id = pg_temp.rid('a_name2')), 120, 'nome cortado em 120');
select is((select name from public.card_images where id = pg_temp.rid('a_name3')), 'image', 'nome vazio vira "image"');
select is((select count(*)::int from public.card_images where id in (pg_temp.rid('a_name1'), pg_temp.rid('a_name2'), pg_temp.rid('a_name3'))
              and (storage_path like '%.png' or storage_path like '%.gif' or storage_path like '%.webp')), 3, 'extensão vem do tipo');

-- ===== 4) upload: só com reserva =====
set local role authenticated;
select pg_temp.as_user('a');
-- v0 (demo local): o envio direto não exige reserva; a regra é a pasta do próprio usuário. A v1 volta a exigir.
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$,
                       pg_temp.uid('a')::text || '/' || pg_temp.cid('a')::text || '/' || gen_random_uuid()::text || '.jpg'),
                'v0: o usuário sobe direto na própria pasta, sem reserva');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$,
                        pg_temp.uid('b')::text || '/' || pg_temp.cid('b')::text || '/' || gen_random_uuid()::text || '.jpg'),
                 '42501', null, 'mas nunca na pasta de outro usuário');
reset role;

set local role authenticated;
select pg_temp.as_user('b');
select pg_temp.reserve('b1', 'b');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$, pg_temp.sp('a1')),
                 '42501', null, 'o b não grava no caminho do a');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$,
                        pg_temp.uid('a')::text || '/' || pg_temp.cid('a')::text || '/' || pg_temp.rid('b1')::text || '.jpg'),
                 '42501', null, 'b não grava na pasta do a, nem usando o id da reserva dele');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('scan-artifacts', %L, '{}')$$, pg_temp.sp('b1')),
                 '42501', null, 'a reserva só vale no bucket card-images');
select lives_ok($$select pg_temp.upload('b1')$$, 'com a reserva, o b sobe os dois arquivos');
select throws_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$, pg_temp.sp('b1')),
                 '23505', null, 'não dá para subir de novo o mesmo caminho');
reset role;

set local role authenticated;
select pg_temp.as_user('a');
select is((select count(*)::int from storage.objects where bucket_id = 'card-images' and name = pg_temp.sp('b1')), 0, 'a não vê o arquivo do b');
select is(pg_temp.upd_objs(), 0, 'ninguém altera objeto do bucket (sem update)');
select lives_ok($$select pg_temp.upload('a1', 2000)$$, 'a sobe os dois arquivos da própria reserva');
select is((select count(*)::int from storage.objects where bucket_id = 'card-images' and name in (pg_temp.sp('a1'), pg_temp.tp('a1'))), 2, 'a vê os próprios arquivos');
reset role;
set local role authenticated;
select pg_temp.as_user('b');
select is((select count(*)::int from storage.objects where bucket_id = 'card-images' and name in (pg_temp.sp('a1'), pg_temp.tp('a1'))), 0, 'b não vê os arquivos do a');
select is(pg_temp.upd_objs(), 0, 'b também não altera nada');
reset role;

-- ===== 5) confirmação =====
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('a1'))$$, '22023', 'invalid_image', 'b não confirma a imagem do a');
reset role;
set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$select public.confirm_card_image(gen_random_uuid())$$, '22023', 'invalid_image', 'imagem que não existe');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('a_name1'))$$, '22023', 'invalid_image', 'sem os arquivos no Storage não confirma');
select lives_ok($$select pg_temp.reserve('c_mime', 'a3', 'image/jpeg', 1000)$$, 'reserva para os casos de confirmação');
select lives_ok($$select pg_temp.upload('c_mime', 2000, 'image/png')$$, 'sobe com mimetype diferente do reservado');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('c_mime'))$$, '22023', 'invalid_image', 'mimetype real diferente do reservado é recusado');
select lives_ok($$select pg_temp.reserve('c_big', 'a3', 'image/jpeg', 1000)$$, 'reserva do arquivo grande');
select lives_ok($$select pg_temp.upload('c_big', 10485761)$$, 'sobe arquivo maior que o declarado');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('c_big'))$$, '22023', 'invalid_image', 'tamanho real acima de 10 MB é recusado');
select lives_ok($$select pg_temp.reserve('c_thumb', 'a3', 'image/jpeg', 1000)$$, 'reserva da miniatura errada');
select lives_ok($$select pg_temp.upload('c_thumb', 2000, 'image/jpeg', 'image/jpeg')$$, 'sobe miniatura que não é webp');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('c_thumb'))$$, '22023', 'invalid_image', 'miniatura que não é webp é recusada');
select lives_ok($$select pg_temp.reserve('c_thumbbig', 'a3', 'image/jpeg', 1000)$$, 'reserva da miniatura grande');
select lives_ok($$select pg_temp.upload('c_thumbbig', 2000, 'image/jpeg', 'image/webp', 1048577)$$, 'sobe miniatura grande demais');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('c_thumbbig'))$$, '22023', 'invalid_image', 'miniatura acima de 1 MB é recusada');
select lives_ok($$select pg_temp.reserve('c_half', 'a3', 'image/jpeg', 1000)$$, 'reserva com só um arquivo');
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{"size": 5, "mimetype": "image/jpeg"}')$$, pg_temp.sp('c_half')), 'sobe só o original');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('c_half'))$$, '22023', 'invalid_image', 'faltando a miniatura não confirma');

select is((select (public.confirm_card_image(pg_temp.rid('a1'))).status), 'ready', 'confirma com os dois arquivos certos');
reset role;
select is((select size_bytes from public.card_images where id = pg_temp.rid('a1')), 2000::bigint, 'guarda o tamanho REAL (não o declarado de 10 MB)');
select is((select is_cover from public.card_images where id = pg_temp.rid('a1')), true, 'a primeira imagem pronta vira capa');

set local role authenticated;
select pg_temp.as_user('a');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('a1'))$$, '22023', 'invalid_image', 'não confirma duas vezes');
select is((select count(*)::int from public.card_images where card_id = pg_temp.cid('a')), 1, 'o dono vê a imagem pronta');
select is((select count(*)::int from public.card_images where status = 'pending'), 0, 'e nenhuma pendente');
reset role;
set local role authenticated;
select pg_temp.as_user('b');
select is((select count(*)::int from public.card_images), 0, 'b não vê imagem do a (nem a dele, que ainda é pending)');
reset role;

-- ===== 6) capa =====
select pg_temp.seed('s2', 'a', 'a', 3000);
select pg_temp.seed('s3', 'a', 'a', 4000);
select throws_ok($$update public.card_images set is_cover = true where id = pg_temp.rid('s2')$$, '23505', null, 'duas capas no mesmo cartão: o banco recusa');
select throws_ok($$update public.card_images set is_cover = true, status = 'pending' where id = pg_temp.rid('s2')$$, '23514', null, 'capa só em imagem pronta');
set local role authenticated;
select pg_temp.as_user('b');
select is(public.set_card_cover(pg_temp.rid('s2')), false, 'b não troca a capa do a');
select is(public.delete_card_image(pg_temp.rid('s2')), false, 'b não apaga a imagem do a');
reset role;
set local role authenticated;
select pg_temp.as_user('a');
select is(public.set_card_cover(pg_temp.rid('s3')), true, 'a troca a capa');
select is(public.set_card_cover(pg_temp.rid('c_half')), false, 'imagem pending não vira capa');
select is(public.set_card_cover(gen_random_uuid()), false, 'imagem inexistente: false');
reset role;
select is((select array_agg(id order by size_bytes) from public.card_images where card_id = pg_temp.cid('a') and is_cover), array[pg_temp.rid('s3')], 'só a s3 é capa agora');
select is((select count(*)::int from public.card_images where card_id = pg_temp.cid('a') and is_cover), 1, 'continua uma capa só');
update public.card_images set created_at = now() - interval '1 hour' where id = pg_temp.rid('a1');
set local role authenticated;
select pg_temp.as_user('a');
select is(public.delete_card_image(pg_temp.rid('s3')), true, 'a apaga a capa');
reset role;
select is((select id from public.card_images where card_id = pg_temp.cid('a') and is_cover), pg_temp.rid('a1'), 'a imagem pronta mais antiga assume a capa');

-- ===== 7) fila de limpeza =====
select is((select count(*)::int from public.card_image_cleanup where path in (pg_temp.sp('s3'), pg_temp.tp('s3'))), 2, 'apagar a imagem põe original e miniatura na fila');
select is((select user_id from public.card_image_cleanup where path = pg_temp.sp('s3')), pg_temp.uid('a'), 'a fila guarda o dono');
select pg_temp.seed('d1', 'b', 'b'); select pg_temp.seed('d2', 'b', 'b'); select pg_temp.seed('d3', 'b', 'b');
delete from public.content_cards where id = pg_temp.cid('b');
select is((select count(*)::int from public.card_images where card_id = pg_temp.cid('b')), 0, 'apagar o cartão apaga as imagens');
select is((select count(*)::int from public.card_image_cleanup where path in
            (pg_temp.sp('d1'), pg_temp.tp('d1'), pg_temp.sp('d2'), pg_temp.tp('d2'), pg_temp.sp('d3'), pg_temp.tp('d3'))), 6,
          'apagar o cartão com 3 imagens põe os 6 arquivos na fila');
set local role authenticated;
select pg_temp.as_user('b');
select is((select count(*)::int from public.card_image_cleanup), 8, 'b lê só a própria fila (6 das imagens prontas + 2 da reserva pendente)');
select is(pg_temp.del_queue(pg_temp.sp('s3')), 0, 'b não apaga linha da fila do a');
select throws_ok($$insert into public.card_image_cleanup (user_id, path) values (pg_temp.uid('b'), 'x')$$, '42501', null, 'ninguém insere na fila à mão');
select is(pg_temp.del_queue(pg_temp.sp('d1')), 1, 'b tira da fila o que já removeu');
reset role;
select is((select count(*)::int from public.card_image_cleanup where path = pg_temp.sp('s3')), 1, 'a linha do a continua na fila');
set local role authenticated;
select pg_temp.as_user('a');
select is((select count(*)::int from public.card_image_cleanup), 2, 'a lê só a própria fila (2)');
reset role;

-- conta apagada: a fila sobrevive (sem chave estrangeira)
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'gone@images.example.test', '{}', '{}', now(), now());
insert into public.content_cards (id, user_id, title, platform) values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000e1', 'g', 'x');
insert into public.card_images (id, user_id, card_id, storage_path, thumb_path, name, mime_type, size_bytes, width, height, status)
values (gen_random_uuid(), '00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c1', 'gone/p.jpg', 'gone/p.thumb.webp', 'n', 'image/jpeg', 5, 1, 1, 'ready');
delete from auth.users where id = '00000000-0000-4000-8000-0000000000e1';
select is((select count(*)::int from public.card_image_cleanup where user_id = '00000000-0000-4000-8000-0000000000e1'), 2, 'apagar a conta também enfileira os arquivos (e a fila sobrevive)');

-- ===== 8) teto de 10 por cartão =====
select pg_temp.seed('l' || g, 'lim', 'lim', 10, g = 1, case when g <= 9 then 'ready' else 'pending' end, false) from generate_series(1, 10) g;
select is((select count(*)::int from public.card_images where card_id = pg_temp.cid('lim')), 10, '9 prontas + 1 pendente = 10 (pendente conta)');
set local role authenticated;
select pg_temp.as_user('lim');
select throws_ok($$select pg_temp.reserve('l11', 'lim')$$, 'P0001', 'image_limit_reached', 'a 11ª imagem é recusada');
select is(public.delete_card_image(pg_temp.rid('l5')), true, 'apagar uma libera vaga');
select lives_ok($$select pg_temp.reserve('l11', 'lim')$$, 'e a nova entra');
reset role;

-- ===== 9) teto de 500 MB (bytes reais) =====
insert into storage.objects (bucket_id, name, metadata)
values ('card-images', pg_temp.uid('q')::text || '/fake/big.jpg', jsonb_build_object('size', 524287900, 'mimetype', 'image/jpeg')),
       ('card-images', pg_temp.uid('lim')::text || '/fake/other-user.jpg', jsonb_build_object('size', 524288000, 'mimetype', 'image/jpeg'));
set local role authenticated;
select pg_temp.as_user('q');
select is((public.card_images_usage() ->> 'used_bytes')::bigint, 524287900::bigint, 'usage soma só os bytes reais do próprio usuário');
select is((public.card_images_usage() ->> 'limit_bytes')::bigint, 524288000::bigint, 'usage informa o teto de 500 MB');
select throws_ok($$select pg_temp.reserve('q_over', 'q', 'image/jpeg', 101)$$, 'P0001', 'storage_quota_reached', 'passar de 500 MB é recusado');
select lives_ok($$select pg_temp.reserve('q_ok', 'q', 'image/jpeg', 100)$$, 'exatamente 500 MB é aceito');
select throws_ok($$select pg_temp.reserve('q_pend', 'q', 'image/jpeg', 1)$$, 'P0001', 'storage_quota_reached', 'reserva pendente (ainda sem arquivo) conta pelo tamanho declarado');
select is((public.card_images_usage() ->> 'used_bytes')::bigint, 524287900::bigint, 'usage não conta reserva sem arquivo');
select throws_ok($$select pg_temp.upload('q_ok', 500, 'image/jpeg', 'image/webp', 100)$$, '42501', 'storage_quota_reached', 'arquivo maior que o declarado (600 bytes reais) é barrado já na gravação');
select lives_ok($$select pg_temp.upload('q_ok', 1, 'image/jpeg', 'image/webp', 1)$$, 'dentro do espaço, a gravação passa');
-- o confirm continua conferindo os bytes reais: aqui o arquivo "cresce" sem passar por um INSERT
reset role;
update storage.objects set metadata = metadata || '{"size":500}' where bucket_id = 'card-images' and name = pg_temp.sp('q_ok');
set local role authenticated;
select pg_temp.as_user('q');
select throws_ok($$select public.confirm_card_image(pg_temp.rid('q_ok'))$$, 'P0001', 'storage_quota_reached', 'confirmar com os bytes reais acima do teto é recusado');
reset role;

-- ===== 10) ritmo: 200 por hora =====
insert into public.card_image_reserve_log (user_id, created_at)
select pg_temp.uid('rate'), now() - interval '5 minutes' from generate_series(1, 199);
insert into public.card_image_reserve_log (user_id, created_at)
select pg_temp.uid('rate'), now() - interval '2 hours' from generate_series(1, 300);
set local role authenticated;
select pg_temp.as_user('rate');
select lives_ok($$select pg_temp.reserve('r200', 'rate')$$, 'a 200ª reserva da hora passa (as de 2 h atrás não contam)');
select throws_ok($$select pg_temp.reserve('r201', 'rate')$$, 'P0001', 'rate_limited', 'a 201ª reserva da hora é recusada');
select ok(public.delete_card_image(pg_temp.rid('r200')) is not null, 'apagar a reserva...');
select throws_ok($$select pg_temp.reserve('r202', 'rate')$$, 'P0001', 'rate_limited', '...não zera o ritmo');
reset role;

-- ===== 11) reserva velha sai =====
select pg_temp.seed('old1', 'conf', 'conf', 10, false, 'pending', false);
update public.card_images set created_at = now() - interval '20 minutes' where id = pg_temp.rid('old1');
select pg_temp.seed('new1', 'conf', 'conf', 10, false, 'pending', false);
set local role authenticated;
select pg_temp.as_user('conf');
select lives_ok($$select pg_temp.reserve('c2', 'conf')$$, 'nova reserva do mesmo usuário');
reset role;
select is((select count(*)::int from public.card_images where id = pg_temp.rid('old1')), 0, 'reserva pending com mais de 15 min foi apagada');
select is((select count(*)::int from public.card_images where id = pg_temp.rid('new1')), 1, 'reserva recente continua');
select is((select count(*)::int from public.card_image_cleanup where path in (pg_temp.sp('old1'), pg_temp.tp('old1'))), 2, 'e os arquivos dela foram para a fila');

-- ===== 12) MCP =====
create temp table _t (k text primary key, token text);
grant select, insert on _t to authenticated, anon;
set local role authenticated;
select pg_temp.as_user('a');
insert into _t select 'a', (public.create_api_token('Claude'))->>'token';
select pg_temp.reserve('m_pend', 'a2');
reset role;
select pg_temp.seed('m1', 'a', 'a2', 1500, true);
select pg_temp.seed('m2', 'a', 'a2', 2500);
update public.card_images set name = 'Primeira' where id = pg_temp.rid('m1');
update public.card_images set name = 'Segunda', position = position + 100 where id = pg_temp.rid('m2');
create function pg_temp.list_a() returns jsonb language sql as $$ select public.mcp_list_cards((select token from _t where k = 'a')) $$;
grant execute on function pg_temp.list_a() to anon;
-- Desde a migração 20261219000200 o `images` do MCP lê os ARQUIVOS do Storage (fonte da v0), não a tabela card_images.
insert into public.content_cards (user_id, title, platform) select id, 'Cartão vazio', 'tiktok' from _u where k = 'a';
create temp table _exp as
select (select count(*)::int from storage.objects o
         where o.bucket_id = 'card-images' and starts_with(o.name, pg_temp.uid('a')::text || '/' || pg_temp.cid('a2')::text || '/')) as n;
grant select on _exp to anon;
set local role anon;
select is((select jsonb_array_length(c -> 'images') from jsonb_array_elements(pg_temp.list_a()) c where c ->> 'title' = 'Cartão a2'), (select n from _exp),
          'mcp_list_cards devolve um item por arquivo do Storage no cartão (não lê mais card_images)');
select is((select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(i) k from jsonb_array_elements(pg_temp.list_a()) c,
            jsonb_array_elements(c -> 'images') i where c ->> 'title' = 'Cartão a2') s), 'is_cover,mime_type,name,size_bytes',
          'cada imagem tem só name, mime_type, size_bytes e is_cover');
select is((select c -> 'images' from jsonb_array_elements(pg_temp.list_a()) c where c ->> 'title' = 'Cartão vazio'), '[]'::jsonb, 'cartão sem imagem: lista vazia');
select ok(position('card-images' in pg_temp.list_a()::text) = 0
      and position(pg_temp.uid('a')::text in pg_temp.list_a()::text) = 0
      and position('storage_path' in pg_temp.list_a()::text) = 0,
      'a resposta do MCP não tem caminho, bucket nem user_id');
reset role;

select * from finish();
rollback;
