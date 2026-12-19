-- Plataforma de criadores (docs/planos/criadores.md): cartões de conteúdo e tokens pessoais para o conector MCP.
-- Aditiva: não toca nas tabelas do scanner (que está congelado, mas continua na main).
--
-- Modelo de acesso:
--  - content_cards: o usuário logado lê/escreve só os próprios cartões (RLS + grants por coluna).
--  - api_tokens: o usuário vê só nome/prefixo/datas dos próprios tokens (nunca o hash) e cria/revoga por RPC.
--  - o conector MCP não tem login: chama as funções `mcp_*` com o token pessoal (chave pública anon). Elas são
--    security definer, validam o token pelo hash e agem SÓ no usuário dono do token. Nenhum service role no app,
--    nenhuma tabela exposta para anon.

create type public.card_platform as enum ('tiktok','youtube','instagram','x');
create type public.card_status   as enum ('idea','script','recording','editing','published');

-- ===== cartões =====
create table public.content_cards (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 200),
  platform       public.card_platform not null,
  status         public.card_status not null default 'idea',
  scheduled_date date,
  hook           text not null default '' check (char_length(hook) <= 500),
  script         text not null default '' check (char_length(script) <= 20000),
  caption        text not null default '' check (char_length(caption) <= 5000),
  notes          text not null default '' check (char_length(notes) <= 10000),
  -- ordem dentro da coluna do quadro; a UI usa o ponto médio entre dois vizinhos. Novos cartões vão para o fim.
  position       double precision not null default extract(epoch from clock_timestamp()),
  source         text not null default 'web' check (source in ('web','mcp')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index content_cards_board_idx    on public.content_cards (user_id, status, position);
create index content_cards_calendar_idx on public.content_cards (user_id, scheduled_date) where scheduled_date is not null;
create trigger content_cards_set_updated_at before update on public.content_cards
  for each row execute function public.set_updated_at();

-- teto por usuário (abuso e custo): 2000 cartões. Vale para qualquer caminho de insert.
create function public.enforce_card_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('content_cards:' || new.user_id::text, 0));
  if (select count(*) from public.content_cards where user_id = new.user_id) >= 2000 then
    raise exception 'card_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger content_cards_limit before insert on public.content_cards
  for each row execute function public.enforce_card_limit();
revoke execute on function public.enforce_card_limit() from public, anon, authenticated, service_role;

alter table public.content_cards enable row level security;
create policy content_cards_select on public.content_cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy content_cards_insert on public.content_cards for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'web');
create policy content_cards_update on public.content_cards for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and source in ('web','mcp'));
create policy content_cards_delete on public.content_cards for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.content_cards from public, anon, authenticated, service_role;
grant select, delete on public.content_cards to authenticated;
grant insert (title, platform, status, scheduled_date, hook, script, caption, notes, position)
  on public.content_cards to authenticated;
grant update (title, platform, status, scheduled_date, hook, script, caption, notes, position)
  on public.content_cards to authenticated;

-- ===== tokens pessoais =====
create table public.api_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  -- sha256 do token (que tem 256 bits aleatórios: não precisa de hash lento). O token em claro nunca é guardado.
  token_hash   bytea not null unique check (octet_length(token_hash) = 32),
  prefix       text not null check (char_length(prefix) = 13),   -- "dino_" + 8 caracteres, só para o usuário reconhecer
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
create index api_tokens_user_idx on public.api_tokens (user_id, created_at desc);

alter table public.api_tokens enable row level security;
create policy api_tokens_select on public.api_tokens for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.api_tokens from public, anon, authenticated, service_role;
-- sem token_hash, sem insert/update/delete: a criação e a revogação passam pelas funções abaixo
grant select (id, name, prefix, created_at, last_used_at, revoked_at) on public.api_tokens to authenticated;

-- Cria um token para o usuário logado e o devolve UMA vez, em claro. Máximo de 10 tokens ativos.
create function public.create_api_token(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(p_name);
  v_token text;
  v_id    uuid;
  v_at    timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || v_uid::text, 0));
  if (select count(*) from public.api_tokens where user_id = v_uid and revoked_at is null) >= 10 then
    raise exception 'token_limit_reached' using errcode = 'P0001';
  end if;

  v_token := 'dino_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_tokens (user_id, name, token_hash, prefix)
  values (v_uid, v_name, sha256(convert_to(v_token, 'UTF8')), left(v_token, 13))
  returning id, created_at into v_id, v_at;

  return jsonb_build_object('id', v_id, 'name', v_name, 'prefix', left(v_token, 13),
                            'created_at', v_at, 'token', v_token);
end;
$$;

-- Revoga um token do próprio usuário. Devolve false se não existe, é de outro usuário ou já estava revogado.
create function public.revoke_api_token(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ok  boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.api_tokens set revoked_at = now()
   where id = p_id and user_id = v_uid and revoked_at is null
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

revoke all on function public.create_api_token(text) from public, anon, authenticated, service_role;
revoke all on function public.revoke_api_token(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_api_token(text) to authenticated;
grant execute on function public.revoke_api_token(uuid) to authenticated;

-- ===== funções do conector MCP (autenticadas pelo token) =====
-- Resolve o token para o usuário dono. Qualquer problema (formato, desconhecido, revogado) dá o MESMO erro
-- `invalid_token` (28000), sem dizer qual. Marca last_used_at no máximo uma vez por minuto.
create function public.mcp_auth(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id  uuid;
  v_uid uuid;
begin
  if p_token is null or p_token !~ '^dino_[0-9a-f]{64}$' then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  select t.id, t.user_id into v_id, v_uid
    from public.api_tokens t
   where t.token_hash = sha256(convert_to(p_token, 'UTF8')) and t.revoked_at is null;
  if v_uid is null then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  update public.api_tokens set last_used_at = now()
   where id = v_id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  return v_uid;
end;
$$;
revoke all on function public.mcp_auth(text) from public, anon, authenticated, service_role;

-- JSON de um cartão para o MCP (sem user_id).
create function public.mcp_card_json(c public.content_cards) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'platform', c.platform, 'status', c.status,
                            'scheduled_date', c.scheduled_date, 'hook', c.hook, 'script', c.script,
                            'caption', c.caption, 'notes', c.notes, 'position', c.position,
                            'source', c.source, 'created_at', c.created_at, 'updated_at', c.updated_at)
$$;
revoke all on function public.mcp_card_json(public.content_cards) from public, anon, authenticated, service_role;

-- Valida um campo de texto do JSON de entrada. Devolve o valor ou o padrão. Erro: invalid_card (22023) + detail.
create function public.mcp_text_field(p_obj jsonb, p_key text, p_max int, p_default text, p_where text) returns text
language plpgsql immutable set search_path = '' as $$
declare v jsonb := p_obj -> p_key;
begin
  if v is null then return p_default; end if;
  if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > p_max then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.' || p_key;
  end if;
  return v #>> '{}';
end;
$$;
revoke all on function public.mcp_text_field(jsonb, text, int, text, text) from public, anon, authenticated, service_role;

-- Monta os campos validados de um cartão a partir do JSON. p_create exige título e rede.
-- Chaves desconhecidas são recusadas (um erro de digitação da IA não pode passar em silêncio).
create function public.mcp_parse_card(p_obj jsonb, p_where text, p_create boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  k      text;
  v_out  jsonb := '{}'::jsonb;
  v      jsonb;
  v_text text;
begin
  if p_obj is null or jsonb_typeof(p_obj) <> 'object' then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where;
  end if;
  for k in select jsonb_object_keys(p_obj) loop
    if k not in ('title','platform','status','scheduled_date','hook','script','caption','notes') then
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.' || k;
    end if;
  end loop;

  if p_obj ? 'title' then
    v_text := public.mcp_text_field(p_obj, 'title', 200, null, p_where);
    if char_length(btrim(v_text)) < 1 then
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.title';
    end if;
    v_out := v_out || jsonb_build_object('title', btrim(v_text));
  elsif p_create then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.title';
  end if;

  if p_obj ? 'platform' then
    v := p_obj -> 'platform';
    if jsonb_typeof(v) <> 'string' or (v #>> '{}') not in ('tiktok','youtube','instagram','x') then
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.platform';
    end if;
    v_out := v_out || jsonb_build_object('platform', v #>> '{}');
  elsif p_create then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.platform';
  end if;

  if p_obj ? 'status' then
    v := p_obj -> 'status';
    if jsonb_typeof(v) <> 'string' or (v #>> '{}') not in ('idea','script','recording','editing','published') then
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.status';
    end if;
    v_out := v_out || jsonb_build_object('status', v #>> '{}');
  end if;

  if p_obj ? 'scheduled_date' then
    v := p_obj -> 'scheduled_date';
    if jsonb_typeof(v) = 'null' then
      v_out := v_out || jsonb_build_object('scheduled_date', null);
    elsif jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\d{4}-\d{2}-\d{2}$' then
      begin
        v_out := v_out || jsonb_build_object('scheduled_date', to_char((v #>> '{}')::date, 'YYYY-MM-DD'));
      exception when others then
        raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.scheduled_date';
      end;
    else
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.scheduled_date';
    end if;
  end if;

  foreach k in array array['hook','script','caption','notes'] loop
    if p_obj ? k then
      v_out := v_out || jsonb_build_object(k, public.mcp_text_field(p_obj, k, case k when 'hook' then 500
                 when 'script' then 20000 when 'caption' then 5000 else 10000 end, '', p_where));
    end if;
  end loop;

  return v_out;
end;
$$;
revoke all on function public.mcp_parse_card(jsonb, text, boolean) from public, anon, authenticated, service_role;

-- ---- ferramentas ----
-- Confere o token e devolve quem é (para o "testar conexão" do conector). Não devolve e-mail nem id de usuário.
create function public.mcp_whoami(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := public.mcp_auth(p_token);
begin
  return jsonb_build_object('ok', true, 'cards', (select count(*) from public.content_cards where user_id = v_uid));
end;
$$;

-- Lista cartões com filtros opcionais. Até 200 por chamada (padrão 100). Ordem: status, posição.
create function public.mcp_list_cards(p_token text, p_status text default null, p_platform text default null,
                                      p_from date default null, p_to date default null, p_limit int default 100)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.mcp_auth(p_token);
  v_lim int  := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  if p_status is not null and p_status not in ('idea','script','recording','editing','published') then
    raise exception 'invalid_filter' using errcode = '22023', detail = 'status';
  end if;
  if p_platform is not null and p_platform not in ('tiktok','youtube','instagram','x') then
    raise exception 'invalid_filter' using errcode = '22023', detail = 'platform';
  end if;
  return coalesce((
    select jsonb_agg(public.mcp_card_json(c) order by c.status, c.position)
      from (select * from public.content_cards c
             where c.user_id = v_uid
               and (p_status is null or c.status = p_status::public.card_status)
               and (p_platform is null or c.platform = p_platform::public.card_platform)
               and (p_from is null or c.scheduled_date >= p_from)
               and (p_to is null or c.scheduled_date <= p_to)
             order by c.status, c.position
             limit v_lim) c
  ), '[]'::jsonb);
end;
$$;

-- Cria de 1 a 50 cartões numa transação (tudo ou nada). Teto de 300 criados pelo MCP por hora e por usuário.
create function public.mcp_create_cards(p_token text, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := public.mcp_auth(p_token);
  v_n    int;
  i      int;
  v_p    jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_c    public.content_cards;
begin
  if p_cards is null or jsonb_typeof(p_cards) <> 'array' then
    raise exception 'invalid_card' using errcode = '22023', detail = 'cards';
  end if;
  v_n := jsonb_array_length(p_cards);
  if v_n < 1 or v_n > 50 then
    raise exception 'invalid_card' using errcode = '22023', detail = 'cards.length';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('mcp_create:' || v_uid::text, 0));
  if (select count(*) from public.content_cards
       where user_id = v_uid and source = 'mcp' and created_at > now() - interval '1 hour') + v_n > 300 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  for i in 0 .. v_n - 1 loop
    v_p := public.mcp_parse_card(p_cards -> i, 'cards[' || i || ']', true);
    insert into public.content_cards (user_id, title, platform, status, scheduled_date, hook, script, caption, notes, source)
    values (v_uid, v_p ->> 'title', (v_p ->> 'platform')::public.card_platform,
            coalesce(v_p ->> 'status', 'idea')::public.card_status, (v_p ->> 'scheduled_date')::date,
            coalesce(v_p ->> 'hook', ''), coalesce(v_p ->> 'script', ''), coalesce(v_p ->> 'caption', ''),
            coalesce(v_p ->> 'notes', ''), 'mcp')
    returning * into v_c;
    v_rows := v_rows || jsonb_build_array(public.mcp_card_json(v_c));
  end loop;
  return v_rows;
end;
$$;

-- Atualiza campos de UM cartão do dono do token (inclui mover de status e de data). Só as chaves enviadas mudam;
-- `scheduled_date: null` tira do calendário. Cartão inexistente ou de outro usuário: card_not_found (P0002).
create function public.mcp_update_card(p_token text, p_card_id uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.mcp_auth(p_token);
  v_p   jsonb;
  v_c   public.content_cards;
begin
  v_p := public.mcp_parse_card(p_patch, 'patch', false);
  if v_p = '{}'::jsonb then
    raise exception 'invalid_card' using errcode = '22023', detail = 'patch';
  end if;

  update public.content_cards c set
         title          = coalesce(v_p ->> 'title', c.title),
         platform       = coalesce((v_p ->> 'platform')::public.card_platform, c.platform),
         status         = coalesce((v_p ->> 'status')::public.card_status, c.status),
         scheduled_date = case when v_p ? 'scheduled_date' then (v_p ->> 'scheduled_date')::date else c.scheduled_date end,
         hook           = coalesce(v_p ->> 'hook', c.hook),
         script         = coalesce(v_p ->> 'script', c.script),
         caption        = coalesce(v_p ->> 'caption', c.caption),
         notes          = coalesce(v_p ->> 'notes', c.notes),
         -- mudou de coluna: vai para o fim da nova coluna
         position       = case when v_p ? 'status' and (v_p ->> 'status')::public.card_status <> c.status
                               then extract(epoch from clock_timestamp()) else c.position end
   where c.id = p_card_id and c.user_id = v_uid
  returning * into v_c;
  if v_c.id is null then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;
  return public.mcp_card_json(v_c);
end;
$$;

revoke all on function public.mcp_whoami(text) from public, anon, authenticated, service_role;
revoke all on function public.mcp_list_cards(text, text, text, date, date, int) from public, anon, authenticated, service_role;
revoke all on function public.mcp_create_cards(text, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.mcp_update_card(text, uuid, jsonb) from public, anon, authenticated, service_role;
-- O token é a credencial: o conector chama com a chave pública (anon). authenticated também, para a própria web testar.
grant execute on function public.mcp_whoami(text) to anon, authenticated;
grant execute on function public.mcp_list_cards(text, text, text, date, date, int) to anon, authenticated;
grant execute on function public.mcp_create_cards(text, jsonb) to anon, authenticated;
grant execute on function public.mcp_update_card(text, uuid, jsonb) to anon, authenticated;

-- Realtime (quando ligado no stack): o quadro pode assinar mudanças dos próprios cartões; a RLS vale para o realtime.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.content_cards;
  end if;
end $$;
