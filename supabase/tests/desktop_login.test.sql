-- Código de uso único do login do aplicativo. Usa usuários próprios (@example.test).
begin;
select plan(37);

create temp table _u (k text primary key, id uuid not null, sid uuid not null);
insert into _u select k, gen_random_uuid(), gen_random_uuid() from unnest(array['a','b','c']) as k;
grant select on _u to authenticated, anon, service_role;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@desktoplogin.example.test',
       'hash-' || k, now(), '{}', '{}', now(), now()
from _u;
insert into auth.sessions (id, user_id, created_at, updated_at) select sid, id, now(), now() from _u;

create temp table _c (k text primary key, code text);
grant select, insert on _c to authenticated, service_role;

-- Verificador e desafio (S256) usados em todos os casos.
create function pg_temp.v() returns text language sql as $$ select repeat('v', 43) $$;
create function pg_temp.ch() returns text language sql as $$
  select rtrim(translate(encode(sha256(convert_to(pg_temp.v(), 'UTF8')), 'base64'), '+/', '-_'), '=')
$$;
create function pg_temp.as_user(p_k text, p_extra jsonb default '{}') returns void language sql as $$
  select set_config('request.jwt.claims',
    (jsonb_build_object('sub', id, 'role', 'authenticated', 'session_id', sid) || p_extra)::text, true)
    from _u where k = p_k
$$;
create function pg_temp.new_code(p_k text, p_name text) returns text language plpgsql as $$
declare j jsonb; begin
  perform pg_temp.as_user(p_k);
  j := public.create_desktop_login_code(pg_temp.ch());
  insert into _c values (p_name, j ->> 'code');
  return j ->> 'status';
end $$;
create function pg_temp.redeem(p_name text, p_verifier text default null, p_platform text default '10.0.0.1',
                               p_client text default null) returns jsonb language sql as $$
  select public.redeem_desktop_login_code(coalesce((select code from _c where k = p_name), p_name),
                                          coalesce(p_verifier, pg_temp.v()), p_platform, p_client)
$$;
grant execute on function pg_temp.v(), pg_temp.ch(), pg_temp.as_user(text, jsonb), pg_temp.new_code(text, text),
  pg_temp.redeem(text, text, text, text) to authenticated, anon, service_role;

-- Privilégios
select ok(not has_table_privilege('anon', 'public.desktop_login_codes', 'select')
      and not has_table_privilege('authenticated', 'public.desktop_login_codes', 'select, insert, update, delete')
      and not has_table_privilege('service_role', 'public.desktop_login_codes', 'select, insert, update, delete')
      and not has_table_privilege('authenticated', 'public.desktop_login_attempts', 'select, insert, update, delete'),
  'ninguém da API toca nas tabelas');
select ok(has_function_privilege('authenticated', 'public.create_desktop_login_code(text)', 'execute')
      and not has_function_privilege('anon', 'public.create_desktop_login_code(text)', 'execute'),
  'só quem está logado cria código');
select ok(has_function_privilege('service_role', 'public.redeem_desktop_login_code(text,text,text,text)', 'execute')
      and not has_function_privilege('authenticated', 'public.redeem_desktop_login_code(text,text,text,text)', 'execute')
      and not has_function_privilege('anon', 'public.redeem_desktop_login_code(text,text,text,text)', 'execute'),
  'só a função de borda (service_role) troca o código');

-- Criação
set local role authenticated;
select is(pg_temp.new_code('a', 'ok'), 'ok', 'conta logada cria um código');
select matches((select code from _c where k = 'ok'), '^[A-Za-z0-9_-]{43}$', 'código de 43 caracteres base64url');
select pg_temp.as_user('a', '{"session_id":"00000000-0000-0000-0000-000000000001"}');
select throws_ok(format('select public.create_desktop_login_code(%L)', pg_temp.ch()), '28000', 'not_authenticated',
  'sessão que não existe mais não cria código');
select pg_temp.as_user('a', '{"client_id":"x"}');
select throws_ok(format('select public.create_desktop_login_code(%L)', pg_temp.ch()), '28000', 'not_authenticated',
  'token de cliente OAuth não cria código');
select pg_temp.as_user('a');
select throws_ok($$select public.create_desktop_login_code('curto')$$, '22023', 'invalid_challenge',
  'desafio fora do formato é recusado');
reset role;
select is((select count(*)::int from public.desktop_login_codes
            where code_hash = sha256(convert_to((select code from _c where k = 'ok'), 'UTF8'))
              and expires_at = created_at + interval '60 seconds'), 1, 'guarda só o hash, com 60 s de validade');

-- Troca
set local role service_role;
select is(pg_temp.redeem('ok', repeat('x', 43)) ->> 'status', 'invalid_code', 'desafio errado é recusado');
select is(pg_temp.redeem('ok') ->> 'email', 'a@desktoplogin.example.test',
  'o verificador certo troca e devolve a conta do código (o erro anterior não o consumiu)');
select is(pg_temp.redeem('ok') ->> 'status', 'invalid_code', 'código repetido é recusado');
select is(pg_temp.redeem(repeat('z', 43)) ->> 'status', 'invalid_code', 'código inventado é recusado');
reset role;

set local role authenticated;
select is(array[pg_temp.new_code('a', 'vencido'), pg_temp.new_code('a', 'cinco'), pg_temp.new_code('b', 'outra'),
                pg_temp.new_code('b', 'sessao'), pg_temp.new_code('c', 'senha')], array['ok','ok','ok','ok','ok'],
  'códigos para os casos seguintes');
reset role;
update public.desktop_login_codes set expires_at = now() - interval '1 second'
 where code_hash = sha256(convert_to((select code from _c where k = 'vencido'), 'UTF8'));

set local role service_role;
select is(pg_temp.redeem('vencido') ->> 'status', 'invalid_code', 'código vencido é recusado');
select is((select count(*)::int from generate_series(1, 5) g
            where pg_temp.redeem('cinco', repeat('x', 43), '10.0.0.2') ->> 'status' = 'invalid_code'), 5,
  'cinco verificadores errados');
select is(pg_temp.redeem('cinco') ->> 'status', 'invalid_code', 'depois de cinco erros o código morre');
select is(pg_temp.redeem('outra') ->> 'user_id', (select id::text from _u where k = 'b'),
  'o código de outra conta entra só nela');
reset role;

set local role authenticated;
select is(pg_temp.new_code('b', 'sessao2'), 'ok', 'mais um da mesma sessão');
reset role;
delete from auth.sessions where id = (select sid from _u where k = 'b');
update auth.users set encrypted_password = 'hash-novo' where id = (select id from _u where k = 'c');
set local role service_role;
select is(pg_temp.redeem('sessao') ->> 'status', 'invalid_code', 'sessão de origem encerrada: recusado');
select is(pg_temp.redeem('sessao2') ->> 'status', 'invalid_code', 'vale para todos os códigos daquela sessão');
select is(pg_temp.redeem('senha') ->> 'status', 'invalid_code', 'senha trocada depois do código: recusado');
reset role;
set local role authenticated;
select pg_temp.as_user('b');
select throws_ok(format('select public.create_desktop_login_code(%L)', pg_temp.ch()), '28000', 'not_authenticated',
  'quem saiu não cria código com o JWT que sobrou');
reset role;

-- Limite de criação por conta
delete from public.desktop_login_codes where user_id = (select id from _u where k = 'a');
set local role authenticated;
select is((select count(*)::int from generate_series(1, 10) g where pg_temp.new_code('a', 'lim' || g) = 'ok'), 10,
  'dez códigos em 10 min');
select pg_temp.as_user('a');
select is(public.create_desktop_login_code(pg_temp.ch()) ->> 'status', 'rate_limited', 'o décimo primeiro é barrado');
reset role;

-- Limite por IP: 20 falhas por usuário final, 600 por quem chama a função.
set local role service_role;
select is((select count(*)::int from generate_series(1, 20) g
            where pg_temp.redeem('nada', null, '10.0.0.9', '203.0.113.5') ->> 'status' = 'invalid_code'), 20,
  'vinte falhas do mesmo usuário');
select is(pg_temp.redeem('lim1', null, '10.0.0.9', '203.0.113.5') ->> 'status', 'rate_limited',
  'a seguir ele é barrado, mesmo com código bom');
select is(pg_temp.redeem('lim1', null, '10.0.0.9', '203.0.113.6') ->> 'status', 'ok',
  'outro usuário atrás do mesmo site continua entrando');
select is((select count(*)::int from generate_series(1, 600) g
            where pg_temp.redeem('nada', null, '10.0.0.7', g::text) ->> 'status' = 'invalid_code'), 600,
  'seiscentas falhas vindas de um mesmo IP chamador');
select is(pg_temp.redeem('lim2', null, '10.0.0.7', 'outro') ->> 'status', 'rate_limited',
  'trocar o usuário informado não escapa do limite do chamador');
reset role;

-- Conferência depois de criar a sessão: vale o estado do momento, não o da hora do consumo.
select ok(has_function_privilege('service_role', 'public.confirm_desktop_login_code(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.confirm_desktop_login_code(text)', 'execute')
      and not has_function_privilege('anon', 'public.confirm_desktop_login_code(text)', 'execute'),
  'só a função de borda (service_role) confere o código');
delete from public.desktop_login_codes;
delete from public.desktop_login_attempts;
set local role authenticated;
select is(array[pg_temp.new_code('a', 'conf'), pg_temp.new_code('a', 'semuso'), pg_temp.new_code('c', 'conf-c')],
  array['ok','ok','ok'], 'códigos para a conferência');
reset role;
set local role service_role;
select is(array[pg_temp.redeem('conf') ->> 'status', pg_temp.redeem('conf-c') ->> 'status'], array['ok','ok'],
  'códigos consumidos');
select is(array[public.confirm_desktop_login_code((select code from _c where k = 'conf')),
                public.confirm_desktop_login_code((select code from _c where k = 'semuso')),
                public.confirm_desktop_login_code(repeat('z', 43))], array[true, false, false],
  'só o código consumido e sem mudança é confirmado');
reset role;
update auth.users set encrypted_password = 'hash-mais-novo' where id = (select id from _u where k = 'c');
set local role service_role;
select ok(not public.confirm_desktop_login_code((select code from _c where k = 'conf-c')),
  'senha trocada depois do consumo: não confirma');
reset role;
update public.desktop_login_codes set used_at = now() - interval '3 minutes'
 where code_hash = sha256(convert_to((select code from _c where k = 'conf'), 'UTF8'));
set local role service_role;
select ok(not public.confirm_desktop_login_code((select code from _c where k = 'conf')),
  'consumo antigo não é confirmado');
reset role;
update public.desktop_login_codes set used_at = now()
 where code_hash = sha256(convert_to((select code from _c where k = 'conf'), 'UTF8'));
delete from auth.sessions where id = (select sid from _u where k = 'a');
set local role service_role;
select ok(not public.confirm_desktop_login_code((select code from _c where k = 'conf')),
  'sessão de origem encerrada depois do consumo: não confirma');
reset role;

select * from finish();
rollback;
