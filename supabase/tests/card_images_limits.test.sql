-- Cota de imagens cobrada pelo servidor (Júlia): 10 por cartão e 500 MB por pessoa em QUALQUER gravação no bucket
-- `card-images` (envio direto do navegador, envio pelo Claude e a escrita final do serviço de Storage).
-- Não supõe banco vazio: usa usuários próprios (@example.test). Rodar: pnpm db:test
-- O envio ao mesmo tempo não cabe num pgTAP (uma transação só); é provado por HTTP contra o Storage.
begin;
select plan(24);

create temp table _u (k text primary key, id uuid not null, token text not null);
insert into _u select k, gen_random_uuid(), 'otto_' || md5('q1' || k) || md5('q2' || k)
from unnest(array['a','b','q','over']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@imglimit.example.test', '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
insert into public.api_tokens (user_id, name, token_hash, prefix)
select id, 'teste', sha256(convert_to(token, 'UTF8')), left(token, 13) from _u;

create temp table _c (k text primary key, id uuid not null, u text not null);
insert into _c values ('a1', gen_random_uuid(), 'a'), ('a2', gen_random_uuid(), 'a'), ('a3', gen_random_uuid(), 'a'),
                      ('a4', gen_random_uuid(), 'a'), ('b1', gen_random_uuid(), 'b'), ('q1', gen_random_uuid(), 'q'),
                      ('o1', gen_random_uuid(), 'over');
grant select on _c to authenticated, anon;
insert into public.content_cards (id, user_id, title, platform)
select c.id, u.id, 'Cartão ' || c.k, 'tiktok' from _c c join _u u on u.k = c.u;

create function pg_temp.uid(p_k text) returns uuid language sql as $$ select id from _u where k = p_k $$;
create function pg_temp.tok(p_k text) returns text language sql as $$ select token from _u where k = p_k $$;
create function pg_temp.cid(p_k text) returns uuid language sql as $$ select id from _c where k = p_k $$;
-- caminho <user>/<cartão>/<n>.jpg
create function pg_temp.p(p_c text, p_n int) returns text language sql as $$
  select u.id::text || '/' || c.id::text || '/' || lpad(p_n::text, 3, '0') || '.jpg' from _c c join _u u on u.k = c.u where c.k = p_c $$;
create function pg_temp.put(p_path text, p_meta jsonb default '{"size":100,"mimetype":"image/jpeg"}') returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata) values ('card-images', p_path, p_meta) $$;
create function pg_temp.n(p_c text) returns int language sql as $$
  select count(*)::int from storage.objects o, _c c, _u u
   where c.k = p_c and u.k = c.u and o.bucket_id = 'card-images' and starts_with(o.name, u.id::text || '/' || c.id::text || '/') $$;
create function pg_temp.as_user(p_k text) returns text language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k = p_k),'role','authenticated','session_id',(select id from _u where k = p_k))::text, true) $$;
grant execute on function pg_temp.uid(text), pg_temp.tok(text), pg_temp.cid(text), pg_temp.p(text, int),
  pg_temp.put(text, jsonb), pg_temp.n(text), pg_temp.as_user(text) to authenticated, anon;

-- ===== 1) 10 por cartão, envio direto do navegador =====
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$select pg_temp.put(pg_temp.p('a1', g)) from generate_series(1, 10) g$$, '10 imagens num cartão passam');
select throws_ok($$select pg_temp.put(pg_temp.p('a1', 11))$$, '42501', 'image_limit_reached', 'a 11ª é recusada pelo banco');
select throws_ok($$select pg_temp.put(pg_temp.p('a2', g)) from generate_series(1, 11) g$$, '42501', 'image_limit_reached', '11 num comando só: nenhuma entra');
select is(pg_temp.n('a2'), 0, 'e o cartão continua vazio');
select lives_ok($$select pg_temp.put(pg_temp.p('a2', 1))$$, 'o limite é por cartão: outro cartão aceita');
select throws_ok($$select pg_temp.put(pg_temp.uid('a')::text || '/' || pg_temp.cid('a1')::text || '/sub/x.jpg')$$,
                 '42501', 'image_limit_reached', 'subpasta dentro do cartão cheio não escapa do limite');
reset role;

-- O serviço de Storage faz a escrita final com um papel que ignora RLS: o limite tem de valer ali também.
select throws_ok($$select pg_temp.put(pg_temp.p('a1', 11))$$, '42501', 'image_limit_reached', 'vale também para quem ignora RLS (escrita final do Storage)');
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'card-images' and name = pg_temp.p('a1', 10);
set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$select pg_temp.put(pg_temp.p('a1', 11))$$, 'apagar uma libera a vaga');
reset role;

-- ===== 2) envio pelo Claude (papel anon, com reserva) =====
select pg_temp.put(pg_temp.p('a3', g)) from generate_series(1, 9) g;
create temp table _r (j jsonb);
grant select, insert on _r to anon;
set local role anon;
select lives_ok($$insert into _r select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a3'), 'image/png', 70)$$, 'com 9 imagens o Claude reserva a 10ª');
reset role;
select pg_temp.put(pg_temp.p('a3', 10)); -- a pessoa envia a 10ª pelo navegador antes de o Claude subir a dele
set local role anon;
select throws_ok($$select pg_temp.put((select j ->> 'path' from _r), '{"mimetype":"image/png","size":70}')$$,
                 '42501', 'image_limit_reached', 'a reserva não passa por cima do limite');
reset role;
set local role anon;
select lives_ok($$insert into _r select public.mcp_reserve_card_image(pg_temp.tok('a'), pg_temp.cid('a4'), 'image/png', 70)$$, 'em cartão com vaga o Claude reserva');
select lives_ok($$select pg_temp.put((select j ->> 'path' from _r order by (j ->> 'path') like '%' || pg_temp.cid('a4')::text || '%' desc limit 1), '{"mimetype":"image/png","size":70}')$$,
                'e o envio dele continua funcionando');
reset role;

-- ===== 3) 500 MB por pessoa, pelo tamanho REAL =====
select pg_temp.put(pg_temp.uid('q')::text || '/' || pg_temp.cid('q1')::text || '/000.jpg', '{"size":524287900,"mimetype":"image/jpeg"}');
set local role authenticated;
select pg_temp.as_user('q');
select throws_ok($$select pg_temp.put(pg_temp.p('q1', 1), '{"contentLength":1,"size":101}')$$,
                 '42501', 'storage_quota_reached', 'passa de 500 MB pelo tamanho real, mesmo declarando 1 byte');
select lives_ok($$select pg_temp.put(pg_temp.p('q1', 1), '{"size":100}')$$, 'exatamente 500 MB é aceito');
select throws_ok($$select pg_temp.put(pg_temp.p('q1', 2), '{"size":1}')$$, '42501', 'storage_quota_reached', 'cheio: nem mais 1 byte');
select throws_ok($$select pg_temp.put(pg_temp.uid('q')::text || '/solta.jpg', '{"size":1}')$$, '42501', 'storage_quota_reached', 'fora de pasta de cartão também conta');
reset role;
set local role authenticated;
select pg_temp.as_user('b');
select lives_ok($$select pg_temp.put(pg_temp.p('b1', 1))$$, 'o espaço cheio de uma pessoa não afeta a outra');
reset role;
set local role anon;
select throws_ok($$select public.mcp_reserve_card_image(pg_temp.tok('q'), pg_temp.cid('q1'), 'image/png', 1)$$,
                 'P0001', 'storage_quota_reached', 'o Claude recebe o motivo já na reserva');
reset role;

-- ===== 4) quem já está acima do limite não perde nada, só não envia mais =====
select pg_temp.put(pg_temp.p('o1', g)) from generate_series(1, 10) g;
insert into storage.objects (bucket_id, name, metadata)
select 'scan-artifacts', pg_temp.p('o1', g), '{"size":100}' from generate_series(11, 12) g;
update storage.objects set bucket_id = 'card-images' where bucket_id = 'scan-artifacts' and starts_with(name, pg_temp.uid('over')::text || '/');
update storage.objects set metadata = '{"size":600000000}' where bucket_id = 'card-images' and name = pg_temp.p('o1', 12);
set local role authenticated;
select pg_temp.as_user('over');
select is(pg_temp.n('o1'), 12, 'continua vendo as 12 imagens (acima de 10 e de 500 MB)');
select throws_ok($$select pg_temp.put(pg_temp.uid('over')::text || '/' || pg_temp.cid('o1')::text || '/013.jpg', '{}')$$,
                 '42501', 'image_limit_reached', 'mas não envia mais no cartão');
select throws_ok($$select pg_temp.put(pg_temp.uid('over')::text || '/outro/1.jpg', '{}')$$,
                 '42501', 'storage_quota_reached', 'nem em outro lugar');
reset role;
delete from storage.objects where bucket_id = 'card-images' and starts_with(name, pg_temp.uid('over')::text || '/');
set local role authenticated;
select pg_temp.as_user('over');
select lives_ok($$select pg_temp.put(pg_temp.p('o1', 1))$$, 'apagando, volta a enviar');
reset role;

-- ===== 5) superfície =====
select ok(not has_function_privilege('anon', 'public.card_images_enforce_limits()', 'execute')
      and not has_function_privilege('authenticated', 'public.card_images_enforce_limits()', 'execute'),
      'a função do limite não é chamável por anon nem authenticated');
select is((select count(*)::int from pg_policy where polrelid = 'storage.objects'::regclass and polpermissive and polcmd in ('w', '*')), 0,
          'ninguém tem UPDATE em storage.objects (mover arquivo não contorna o limite)');

select * from finish();
rollback;
