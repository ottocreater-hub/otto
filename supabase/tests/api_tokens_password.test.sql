-- Trocar a senha revoga os tokens do conector do próprio usuário, e só eles. Usa usuários próprios (@example.test).
begin;
select plan(14);

create temp table _u (k text primary key, id uuid not null);
insert into _u select k, gen_random_uuid() from unnest(array['a','b']) as k;
grant select on _u to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@pwrevoke.example.test',
       'hash-antigo-' || k, '{}', '{}', now(), now()
from _u;
-- leva D: toda chamada do site vem com uma sessão viva (aqui, id da sessão = id do usuário)
insert into auth.sessions (id, user_id, created_at, updated_at) select id, id, now(), now() from _u;
create temp table _t (k text primary key, id uuid, token text);
grant select, insert on _t to authenticated, anon;
create function pg_temp.as_user(p_k text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',(select id from _u where k=p_k))::text, true)
$$;
grant execute on function pg_temp.as_user(text) to authenticated, anon;
create function pg_temp.new_token(p_k text, p_name text) returns void language plpgsql as $$
declare j jsonb; begin
  j := public.create_api_token(p_name);
  insert into _t values (p_k, (j->>'id')::uuid, j->>'token');
end $$;
grant execute on function pg_temp.new_token(text,text) to authenticated;
create function pg_temp.active(p_k text) returns int language sql as $$
  select count(*)::int from public.api_tokens where user_id = (select id from _u where k = p_k) and revoked_at is null
$$;

set local role authenticated;
select pg_temp.as_user('a'); select pg_temp.new_token('a1', 'um'); select pg_temp.new_token('a2', 'dois');
select pg_temp.new_token('old', 'já revogado');
select public.revoke_api_token((select id from _t where k = 'old'));
select pg_temp.as_user('b'); select pg_temp.new_token('b1', 'da conta b');
reset role;
update public.api_tokens set revoked_at = '2020-01-01' where id = (select id from _t where k = 'old');

select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
            where oid = 'public.revoke_api_tokens_on_password_change()'::regprocedure),
  'a função do gatilho é security definer com search_path vazio');
select ok(not has_function_privilege('anon', 'public.revoke_api_tokens_on_password_change()', 'execute')
      and not has_function_privilege('authenticated', 'public.revoke_api_tokens_on_password_change()', 'execute')
      and not has_function_privilege('service_role', 'public.revoke_api_tokens_on_password_change()', 'execute'),
  'ninguém da API executa a função');

update auth.users set raw_user_meta_data = '{"x":1}', updated_at = now() where id = (select id from _u where k = 'a');
select is(pg_temp.active('a'), 2, 'mudar outra coisa do usuário não revoga');
update auth.users set encrypted_password = encrypted_password where id = (select id from _u where k = 'a');
select is(pg_temp.active('a'), 2, 'gravar a mesma senha não revoga');

update auth.users set encrypted_password = 'hash-novo' where id = (select id from _u where k = 'a');
select is(pg_temp.active('a'), 0, 'trocar a senha revoga todos os tokens ativos do usuário');
select is(pg_temp.active('b'), 1, 'os tokens de outro usuário continuam');
select is((select revoked_at from public.api_tokens where id = (select id from _t where k = 'old')),
  '2020-01-01'::timestamptz, 'token já revogado mantém a data original');
select throws_ok(format('select public.mcp_whoami(%L)', (select token from _t where k = 'a1')),
  '28000', 'invalid_token', 'o token antigo é recusado pelo conector');
select lives_ok(format('select public.mcp_whoami(%L)', (select token from _t where k = 'b1')),
  'o token do outro usuário continua valendo');

set local role authenticated;
select pg_temp.as_user('a');
select lives_ok($$select pg_temp.new_token('a3', 'depois da troca')$$, 'depois da troca dá para criar um token novo');
reset role;
select is(pg_temp.active('a'), 1, 'o token novo fica ativo');

-- ===== sessão encerrada não cria token =====
create function pg_temp.as_session(p_k text, p_sid uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id from _u where k=p_k),'role','authenticated','session_id',p_sid)::text, true)
$$;
grant execute on function pg_temp.as_session(text, uuid) to authenticated;
insert into auth.sessions (id, user_id, created_at, updated_at)
select '11111111-1111-4111-8111-111111111111', id, now(), now() from _u where k = 'b';

set local role authenticated;
select pg_temp.as_session('b', '11111111-1111-4111-8111-111111111111');
select lives_ok($$select pg_temp.new_token('b2', 'sessão viva')$$, 'sessão viva cria token');
select pg_temp.as_session('a', '22222222-2222-4222-8222-222222222222');
select throws_ok($$select public.create_api_token('sessão encerrada')$$, '28000', 'not_authenticated',
  'JWT de sessão encerrada não cria token');
select pg_temp.as_session('a', '11111111-1111-4111-8111-111111111111');
select throws_ok($$select public.create_api_token('sessão alheia')$$, '28000', 'not_authenticated',
  'sessão de outro usuário não serve');
reset role;

select * from finish();
rollback;
