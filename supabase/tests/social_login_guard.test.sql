-- Entrar com Google e GitHub (leva D): trava de junção, corte, sessão viva e marca do aviso.
-- Não supõe banco vazio: usa usuários próprios e desfaz tudo no fim. Rodar: pnpm db:test
--
-- A prova de e-mail só existe para Gmail ou Google de empresa (`hd`). Os endereços @gmail.com daqui têm "_", que o
-- Gmail não aceita: não são de ninguém. Nada é enviado e nada fica no banco.
begin;
select plan(141);

create temp table _u (k text primary key, id uuid not null, email text not null);
grant select on _u to authenticated, anon;

create function pg_temp.uid(p_k text) returns uuid language sql as $$ select id from _u where k = p_k $$;
create function pg_temp.mail(p_k text) returns text language sql as $$ select email from _u where k = p_k $$;

-- conta nova: com ou sem senha, no domínio pedido
create function pg_temp.mk(p_k text, p_pass boolean default true, p_dom text default 'gmail.com') returns void
language plpgsql as $$
declare v_id uuid := gen_random_uuid(); v_mail text := 'leva_d_' || p_k || '_example_test@' || p_dom;
begin
  insert into _u values (p_k, v_id, v_mail);
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v_mail,
          case when p_pass then 'hash-de-teste' end, '{}', '{}', now(), now());
end $$;

-- um login social chegando (p_over troca campos do que o provedor respondeu)
create function pg_temp.link(p_k text, p_provider text, p_over jsonb default '{}') returns void language sql as $$
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  select gen_random_uuid()::text, u.id,
         jsonb_build_object('sub', u.id, 'email', u.email, 'email_verified', true) || p_over, p_provider, now(), now()
    from _u u where u.k = p_k $$;

create function pg_temp.has_pass(p_k text) returns boolean language sql as $$
  select coalesce(encrypted_password, '') <> '' from auth.users where id = pg_temp.uid(p_k) $$;
create function pg_temp.providers(p_k text) returns text language sql as $$
  select coalesce(string_agg(provider, ',' order by provider), '') from auth.identities where user_id = pg_temp.uid(p_k) $$;
create function pg_temp.sess(p_k text, p_sid uuid default null) returns uuid language sql as $$
  insert into auth.sessions (id, user_id, created_at, updated_at)
  values (coalesce(p_sid, gen_random_uuid()), pg_temp.uid(p_k), now(), now()) returning id $$;
-- quem está chamando o site: usuário e sessão (nulo = token sem session_id)
create function pg_temp.as_user(p_k text, p_sid uuid) returns text language sql as $$
  select set_config('request.jwt.claims',
    jsonb_strip_nulls(jsonb_build_object('sub', pg_temp.uid(p_k), 'role', 'authenticated', 'session_id', p_sid))::text, true) $$;
grant execute on function pg_temp.uid(text), pg_temp.mail(text), pg_temp.as_user(text, uuid) to authenticated;

-- ===== 1) a tabela de junção, nos dois provedores =====
select pg_temp.mk('outro');
select pg_temp.mk('velho_email', true);
select throws_ok($$select pg_temp.link('outro', 'facebook')$$, 'PT403', 'social_refused', 'provedor que não é Google nem GitHub é recusado');
select lives_ok($$select pg_temp.link('velho_email', 'email')$$, 'o provedor email passa direto');
select ok(pg_temp.has_pass('velho_email'), 'e não mexe na senha');

select pg_temp.mk('nv_' || p, false, 'example.test'), pg_temp.mk('dif_' || p, true), pg_temp.mk('nova_' || p, false, 'example.test'),
       pg_temp.mk('prova_' || p, true), pg_temp.mk('sem_' || p, true, 'example.test'), pg_temp.mk('caixa_' || p, true)
  from unnest(array['google','github']) p;

select throws_ok(format($$select pg_temp.link('nv_%s', %L, '{"email_verified":false}')$$, p, p), 'PT403', 'social_refused',
                 p || ': e-mail não verificado é recusado, mesmo em conta nova')
  from unnest(array['google','github']) p;
select throws_ok(format($$select pg_temp.link('dif_%s', %L, '{"email":"leva_d_outra_pessoa@gmail.com"}')$$, p, p),
                 'PT403', 'social_refused', p || ': e-mail diferente do da conta é recusado')
  from unnest(array['google','github']) p;
select lives_ok(format($$select pg_temp.link('nova_%s', %L)$$, p, p), p || ': conta nova é criada, sem prova de dono')
  from unnest(array['google','github']) p;
select ok(not pg_temp.has_pass('nova_' || p)
          and (select access_reset_at is null from public.profiles where id = pg_temp.uid('nova_' || p))
          and not exists (select 1 from public.access_cuts where user_id = pg_temp.uid('nova_' || p)),
          p || ': conta nova fica sem senha, sem corte e sem aviso')
  from unnest(array['google','github']) p;

select throws_ok(format($$select pg_temp.link('sem_%s', %L)$$, p, p), 'PT403', 'social_refused',
                 p || ': conta com senha e domínio sem prova é recusada')
  from unnest(array['google','github']) p;
select ok(pg_temp.has_pass('sem_' || p) and pg_temp.providers('sem_' || p) = '', p || ': a senha e a conta ficam como estavam')
  from unnest(array['google','github']) p;

select lives_ok(format($$select pg_temp.link('prova_%s', %L)$$, p, p), p || ': conta com senha e Gmail verificado junta')
  from unnest(array['google','github']) p;
select ok(not pg_temp.has_pass('prova_' || p) and pg_temp.providers('prova_' || p) = p
          and (select access_reset_at is not null and access_reset_provider = p
                 from public.profiles where id = pg_temp.uid('prova_' || p)),
          p || ': corta a senha e marca o aviso com o provedor')
  from unnest(array['google','github']) p;

select lives_ok(format($$select pg_temp.link('caixa_%s', %L, jsonb_build_object('email', upper(pg_temp.mail('caixa_%s'))))$$, p, p, p),
                 p || ': e-mail em maiúsculas é o mesmo e-mail')
  from unnest(array['google','github']) p;

-- Google de empresa (`hd`) prova; o mesmo campo no GitHub não vale
select pg_temp.mk('empresa', true, 'example.test');
select throws_ok($$select pg_temp.link('empresa', 'github', '{"custom_claims":{"hd":"example.test"}}')$$, 'PT403', 'social_refused',
                 'github: `hd` não serve de prova');
select lives_ok($$select pg_temp.link('empresa', 'google', '{"custom_claims":{"hd":"example.test"}}')$$, 'google de empresa junta');
select ok(not pg_temp.has_pass('empresa'), 'e corta a senha');

-- duas entradas sociais: com prova nas duas, junta sem cortar
select pg_temp.mk('duas_' || p, false), pg_temp.mk('velha_' || p, false, 'example.test'), pg_temp.mk('nova2_' || p, false)
  from unnest(array['google','github']) p;
select pg_temp.link('duas_google', 'github'), pg_temp.link('duas_github', 'google');
select pg_temp.sess('duas_google'), pg_temp.sess('duas_github');
select lives_ok(format($$select pg_temp.link('duas_%s', %L)$$, p, p), p || ': segunda entrada com prova nas duas junta')
  from unnest(array['google','github']) p;
select ok((select count(*) from auth.sessions where user_id = pg_temp.uid('duas_' || p)) = 1
          and pg_temp.providers('duas_' || p) = 'github,google'
          and (select access_reset_at is null from public.profiles where id = pg_temp.uid('duas_' || p)),
          p || ': sem corte e sem aviso')
  from unnest(array['google','github']) p;

-- entrada antiga sem prova: a nova não entra; entrada antiga com prova e nova sem prova: também não
select pg_temp.link('velha_google', 'github'), pg_temp.link('velha_github', 'google');
select throws_ok(format($$select pg_temp.link('velha_%s', %L, '{"custom_claims":{"hd":"example.test"}}')$$, p, p),
                 'PT403', 'social_refused', p || ': recusada quando a entrada antiga não provou o e-mail')
  from unnest(array['google','github']) p;
select pg_temp.link('nova2_google', 'github'), pg_temp.link('nova2_github', 'google');
select throws_ok(format($$select pg_temp.link('nova2_%s', %L, '{"email_verified":"nao"}')$$, p, p),
                 'PT403', 'social_refused', p || ': recusada quando a entrada nova não provou o e-mail')
  from unnest(array['google','github']) p;

-- conta sem senha que entrava por link no e-mail: conta como antiga
select pg_temp.mk('link_sem', false, 'example.test');
select pg_temp.mk('link_com', false);
select pg_temp.link('link_sem', 'email'), pg_temp.link('link_com', 'email');
select throws_ok($$select pg_temp.link('link_sem', 'github')$$, 'PT403', 'social_refused', 'conta por link de e-mail, sem prova: recusada');
select lives_ok($$select pg_temp.link('link_com', 'github')$$, 'conta por link de e-mail, com prova: junta e corta');
select ok(pg_temp.providers('link_com') = 'github'
          and (select access_reset_at is null from public.profiles where id = pg_temp.uid('link_com'))
          and exists (select 1 from public.access_cuts where user_id = pg_temp.uid('link_com')),
          'sem senha: corta sem aviso');

-- ===== 2) o corte leva tudo o que era antigo =====
select pg_temp.mk('v');
create temp table _v as select gen_random_uuid() as sid, gen_random_uuid() as factor, gen_random_uuid() as client,
  gen_random_uuid() as card, gen_random_uuid() as project;
grant select on _v to authenticated;
select pg_temp.link('v', 'email');
select pg_temp.sess('v', (select sid from _v));
insert into auth.refresh_tokens (token, user_id, session_id, created_at, updated_at)
select 'leva-d-refresh', pg_temp.uid('v')::text, sid, now(), now() from _v;
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to)
select gen_random_uuid(), pg_temp.uid('v'), t::auth.one_time_token_type, 'leva-d-' || t, pg_temp.mail('v')
  from unnest(array['recovery_token','email_change_token_new']) t;
update auth.users set email_change = 'intruso@example.test', email_change_token_new = 'x', recovery_token = 'y' where id = pg_temp.uid('v');
insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret, friendly_name)
select factor, pg_temp.uid('v'), 'totp', 'verified', now(), now(), 'segredo-de-teste', 'do intruso' from _v;
insert into auth.mfa_recovery_code_sets (id, user_id, mfa_factor_id) select gen_random_uuid(), pg_temp.uid('v'), factor from _v;
insert into auth.webauthn_credentials (user_id, credential_id, public_key) values (pg_temp.uid('v'), '\x01', '\x02');
insert into auth.webauthn_challenges (user_id, challenge_type, session_data, expires_at)
values (pg_temp.uid('v'), 'registration', '{}', now() + interval '5 minutes');
insert into auth.oauth_clients (id, registration_type, redirect_uris, grant_types, token_endpoint_auth_method, client_type)
select client, 'dynamic', 'https://example.test/cb', 'authorization_code', 'none', 'public' from _v;
insert into auth.oauth_consents (id, user_id, client_id, scopes) select gen_random_uuid(), pg_temp.uid('v'), client, 'openid' from _v;
insert into auth.oauth_authorizations (id, authorization_id, client_id, user_id, redirect_uri, scope)
select gen_random_uuid(), 'leva-d-autorizacao', client, pg_temp.uid('v'), 'https://example.test/cb', 'openid' from _v;
insert into auth.flow_state (id, user_id, provider_type, authentication_method)
values (gen_random_uuid(), pg_temp.uid('v'), 'email', 'recovery');
insert into public.api_tokens (user_id, name, token_hash, prefix, last_used_at)
values (pg_temp.uid('v'), 'do intruso', sha256('leva-d-chave'), 'otto_levad001', now());
insert into public.desktop_login_codes (code_hash, user_id, session_id, challenge, password_mark, used_at, expires_at)
select sha256(convert_to('leva-d-codigo', 'UTF8')), pg_temp.uid('v'), sid, repeat('a', 43), sha256(convert_to('hash-de-teste', 'UTF8')),
       now(), now() + interval '2 minutes' from _v;
insert into public.content_cards (id, user_id, title, platform) select card, pg_temp.uid('v'), 'Cartão antigo', 'tiktok' from _v;
insert into public.card_images (id, user_id, card_id, storage_path, thumb_path, name, mime_type, size_bytes, width, height, status)
select gen_random_uuid(), pg_temp.uid('v'), card, pg_temp.uid('v') || '/c/1.jpg', pg_temp.uid('v') || '/c/1.webp', 'n', 'image/jpeg',
       5, 1, 1, 'ready' from _v;

select is(public.confirm_desktop_login_code('leva-d-codigo'), true, 'antes do corte, o código do aplicativo vale');
select lives_ok($$select pg_temp.link('v', 'github')$$, 'a dona chega pelo GitHub');

create function pg_temp.left_in(p_table text) returns bigint language plpgsql as $$
declare n bigint; begin
  execute format('select count(*) from %s where user_id::text = %L', p_table, pg_temp.uid('v')) into n;
  return n;
end $$;
select is(pg_temp.left_in(t), 0::bigint, 'corte: nada sobra em ' || t)
  from unnest(array['auth.sessions','auth.refresh_tokens','auth.one_time_tokens','auth.flow_state','auth.mfa_factors',
                    'auth.mfa_recovery_code_sets','auth.webauthn_credentials','auth.webauthn_challenges',
                    'auth.oauth_consents','auth.oauth_authorizations','public.desktop_login_codes']) t;
select is(public.confirm_desktop_login_code('leva-d-codigo'), false, 'corte: o código do aplicativo deixa de valer');
select is(pg_temp.providers('v'), 'github', 'corte: o login antigo por e-mail sai');
select ok((select coalesce(encrypted_password, '') = '' and email_change = '' and email_change_token_new = '' and recovery_token = ''
             from auth.users where id = pg_temp.uid('v')), 'corte: senha, troca de e-mail e links pendentes saem');
select is((select count(*) from public.api_tokens where user_id = pg_temp.uid('v') and revoked_at is null), 0::bigint,
          'corte: as chaves do conector caem');
select is((select count(*) from public.content_cards where user_id = pg_temp.uid('v')), 1::bigint, 'corte: os cartões ficam');
select is((select count(*) from public.card_images where user_id = pg_temp.uid('v')), 1::bigint, 'corte: as imagens ficam');

-- ===== 3) o que o site pergunta =====
create temp table _n as select pg_temp.sess('v') as sid;
grant select on _n to authenticated;
set local role authenticated;
select pg_temp.as_user('v', (select sid from _n));
select is(public.account_access() - 'reset', '{"has_password":false,"claude_connected":false}'::jsonb, 'conta: sem senha e sem Claude');
select is((public.account_access() -> 'reset') - 'at', '{"provider":"github","claude":true}'::jsonb,
          'aviso: provedor, e avisa do Claude porque a chave cortada tinha sido usada');
select throws_ok($$update public.profiles set access_reset_at = null$$, '42501', null, 'a marca não se apaga por update');
select throws_ok($$select * from public.access_cuts$$, '42501', null, 'o registro do corte não é visível');
select lives_ok($$select public.dismiss_access_reset()$$, 'fechar o aviso');
select lives_ok($$select public.dismiss_access_reset()$$, 'fechar de novo não dá erro');
select is(public.account_access() -> 'reset', 'null'::jsonb, 'o aviso some');
reset role;
select ok(exists (select 1 from public.access_cuts where user_id = pg_temp.uid('v')), 'fechar o aviso não apaga a proteção');

-- ===== 4) pedidos do estranho que já estavam em andamento =====
set constraints auth.require_session_after_cut immediate;
delete from auth.sessions where user_id = pg_temp.uid('v');
select throws_ok($$update auth.users set encrypted_password = 'do-intruso' where id = pg_temp.uid('v')$$,
                 'PT403', 'access_was_reset', 'senha gravada sem sessão viva depois do corte é recusada');
select throws_ok($$update auth.users set email_change = 'intruso@example.test' where id = pg_temp.uid('v')$$,
                 'PT403', 'access_was_reset', 'troca de e-mail é recusada');
select throws_ok($$update auth.users set phone_change = '5511999999999' where id = pg_temp.uid('v')$$,
                 'PT403', 'access_was_reset', 'troca de telefone é recusada');
select throws_ok($$insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
                   values (gen_random_uuid(), pg_temp.uid('v'), 'totp', 'unverified', now(), now())$$,
                 'PT403', 'access_was_reset', 'segundo fator novo é recusado');
select throws_ok($$insert into auth.webauthn_credentials (user_id, credential_id, public_key) values (pg_temp.uid('v'), '\x03', '\x04')$$,
                 'PT403', 'access_was_reset', 'chave de acesso nova é recusada');
select throws_ok($$insert into auth.oauth_consents (id, user_id, client_id, scopes)
                   select gen_random_uuid(), pg_temp.uid('v'), client, 'openid' from _v$$,
                 'PT403', 'access_was_reset', 'autorização a aplicativo é recusada');
select pg_temp.sess('v');
select lives_ok($$update auth.users set encrypted_password = 'da-dona' where id = pg_temp.uid('v')$$, 'com sessão viva, a dona cria a senha');
delete from auth.sessions where user_id = pg_temp.uid('v');
update public.access_cuts set cut_at = now() - interval '25 hours' where user_id = pg_temp.uid('v');
select lives_ok($$update auth.users set encrypted_password = 'depois', email_change = 'novo@example.test' where id = pg_temp.uid('v')$$,
                'passadas 24 h, volta ao normal');

-- ===== 5) sessão encerrada não lê nem grava =====
select pg_temp.mk('s', true, 'example.test');
select pg_temp.mk('t', true, 'example.test');
create temp table _s as
  select pg_temp.sess('s') as live, pg_temp.sess('s') as expired, pg_temp.sess('t') as foreign_sid, gen_random_uuid() as card;
update auth.sessions set not_after = now() - interval '1 minute' where id = (select expired from _s);
grant select on _s to authenticated;
insert into public.content_cards (id, user_id, title, platform) select card, pg_temp.uid('s'), 'Meu', 'tiktok' from _s;
insert into public.content_series (user_id, name, platform, weekdays) values (pg_temp.uid('s'), 'Série', 'tiktok', '{1}');
insert into public.script_templates (user_id, name) values (pg_temp.uid('s'), 'Modelo');
insert into public.api_tokens (user_id, name, token_hash, prefix) values (pg_temp.uid('s'), 'k', sha256('leva-d-s'), 'otto_levad002');
insert into storage.objects (bucket_id, name, metadata)
select 'card-images', pg_temp.uid('s') || '/' || card || '/a.jpg', '{"size":5,"mimetype":"image/jpeg"}' from _s;

create function pg_temp.seen() returns text language sql as $$
  select concat_ws(',', (select count(*) from public.profiles), (select count(*) from public.content_cards),
    (select count(*) from public.content_series), (select count(*) from public.script_templates),
    (select count(*) from public.api_tokens), (select count(*) from storage.objects where bucket_id = 'card-images')) $$;
grant execute on function pg_temp.seen() to authenticated;

set local role authenticated;
select pg_temp.as_user('s', (select live from _s));
select is(pg_temp.seen(), '1,1,1,1,1,1', 'sessão viva lê o que é seu');
reset role;

-- conta nova, sem nada além do perfil
select pg_temp.mk('z', true, 'example.test');
create temp table _z as select pg_temp.sess('z') as live;
grant select on _z to authenticated;
set local role authenticated;
select pg_temp.as_user('z', (select live from _z));
select is(pg_temp.seen(), '1,0,0,0,0,0', 'conta nova com sessão viva: lê vazio, sem erro');

select pg_temp.as_user('s', (select live from _s));
select lives_ok($$insert into public.content_cards (title, platform) values ('novo', 'tiktok')$$, 'sessão viva: cria cartão');
with u as (update public.content_cards set title = 'mudado' where title = 'novo' returning 1)
select is((select count(*) from u), 1::bigint, 'sessão viva: altera');
with d as (delete from public.content_cards where title = 'mudado' returning 1)
select is((select count(*) from d), 1::bigint, 'sessão viva: apaga');
select lives_ok(format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$,
                       pg_temp.uid('s') || '/x/viva.jpg'), 'sessão viva: envia imagem');
reset role;

-- cada leitura e cada escrita sozinha: a pessoa tem linha, então vazio aqui seria "não existe" no site
create temp table _op (n int generated always as identity, k text not null, q text not null);
insert into _op (k, q) values
  ('lê perfil', 'select * from public.profiles'),
  ('lê cartões', 'select * from public.content_cards'),
  ('lê séries', 'select * from public.content_series'),
  ('lê modelos', 'select * from public.script_templates'),
  ('lê chaves', 'select id from public.api_tokens'),
  ('lê imagens', $$select * from storage.objects where bucket_id = 'card-images'$$),
  ('não cria cartão', $$insert into public.content_cards (title, platform) values ('x', 'tiktok')$$),
  ('não altera', $$update public.content_cards set title = 'x'$$),
  ('não apaga', $$delete from public.content_cards$$),
  ('não envia imagem', format($$insert into storage.objects (bucket_id, name, metadata) values ('card-images', %L, '{}')$$,
                              pg_temp.uid('s') || '/x/b.jpg'));
create temp table _dead (k text primary key, sid uuid);
insert into _dead select 'sessão que não existe', gen_random_uuid() union all select 'sessão vencida', expired from _s
  union all select 'sessão de outra conta', foreign_sid from _s union all select 'token sem sessão', null;
grant select on _op, _dead to authenticated;

-- numa função para a linha do teste sair sozinha (o pg_prove só conta linhas que começam com "ok")
create function pg_temp.dead(p_k text, p_sid uuid) returns setof text language plpgsql as $$
declare r record;
begin
  perform pg_temp.as_user('s', p_sid);
  for r in select k, q from _op order by n loop
    return next throws_ok(r.q, '28000', 'not_authenticated', p_k || ': ' || r.k);
  end loop;
end $$;
-- verdadeiro se a consulta não devolve nem toca linha nenhuma, com ou sem o erro de sessão
create function pg_temp.nothing(p_q text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute p_q;
  get diagnostics n = row_count;
  return n = 0;
exception when invalid_authorization_specification then
  return true;
end $$;
grant execute on function pg_temp.dead(text, uuid), pg_temp.nothing(text) to authenticated;

set local role authenticated;
select pg_temp.dead(d.k, d.sid) from _dead d order by d.k;

-- conta sem linhas e sessão morta: vazio ou 28000, nunca a linha de outra pessoa
select pg_temp.as_user('z', gen_random_uuid());
select ok(pg_temp.nothing(q), 'sem linhas e sem sessão: ' || k || ' (nada de outra pessoa)')
  from _op where k not in ('não cria cartão', 'não envia imagem') order by n;
reset role;
select is((select concat_ws(',', (select count(*) from public.content_cards where user_id = pg_temp.uid('s') and title = 'Meu'),
                  (select count(*) from storage.objects where bucket_id = 'card-images'
                     and name like pg_temp.uid('s') || '/%'))), '1,2', 'nada foi alterado, apagado nem enviado');

set local role authenticated;
select pg_temp.as_user('s', null);
select throws_ok(f, '28000', 'not_authenticated', 'sem sessão: ' || f)
  from unnest(array[
    'select public.account_access()',
    'select public.dismiss_access_reset()',
    'select public.create_api_token(''x'')',
    'select public.revoke_api_token(gen_random_uuid())',
    'select public.card_images_usage()',
    'select public.confirm_card_image(gen_random_uuid())',
    'select public.delete_card_image(gen_random_uuid())',
    'select public.set_card_cover(gen_random_uuid())',
    'select public.reserve_card_image(gen_random_uuid(), ''image/jpeg'', 1, ''n'', 1, 1)',
    'select public.request_scan(gen_random_uuid())',
    'select public.cancel_scan(gen_random_uuid())',
    'select public.create_desktop_login_code(repeat(''a'', 43))'
  ]) f;
reset role;

-- ===== 6) para o que for criado depois =====
select is((
  select coalesce(string_agg(c.relname, ','), '') from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
     and (has_table_privilege('authenticated', c.oid, 'select,insert,update,delete')
          or has_any_column_privilege('authenticated', c.oid, 'select,insert,update'))
     and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'live_session' and not p.polpermissive)
), '', 'toda tabela aberta ao site exige sessão viva');
select is((
  select coalesce(string_agg(p.proname, ','), '') from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and has_function_privilege('authenticated', p.oid, 'execute')
     and p.prosrc !~ '(require_live_session|session_alive)'
     -- fora da regra: a própria pergunta, a função que já conferia, a lista de espera e o conector (token próprio)
     and p.proname not in ('session_alive', 'create_desktop_login_code', 'join_waitlist')
     and p.proname !~ '^mcp_'
), '', 'toda função com permissão de dono aberta ao site confere a sessão');
-- o `(select ...)` faz rodar uma vez por consulta; sem a função nova, sessão encerrada voltaria a ler 0 linhas
select is((
  select coalesce(string_agg(p.polrelid::regclass::text, ','), '') from pg_policy p
   where p.polname = 'live_session'
     and (p.polpermissive or p.polcmd <> '*' or p.polroles <> array['authenticated'::regrole::oid]
          or coalesce(pg_get_expr(p.polqual, p.polrelid), '')
             !~ '^\( SELECT (public\.)?assert_live_session\(\) AS assert_live_session\)$'
          or coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
             !~ '^\( SELECT (public\.)?assert_live_session\(\) AS assert_live_session\)$')
), '', 'toda política live_session é restritiva e usa assert_live_session');
select ok(not has_function_privilege('anon', 'public.account_access()', 'execute')
          and not has_function_privilege('anon', 'public.assert_live_session()', 'execute')
          and not has_function_privilege('anon', 'public.dismiss_access_reset()', 'execute')
          and not has_function_privilege('anon', 'public.session_alive()', 'execute'), 'anon não chama as funções novas');

select * from finish();
rollback;
