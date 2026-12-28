-- Leva C (Otto): séries, modelos de roteiro próprios e resultado do post. Aditiva: duas tabelas novas e colunas nulas.
-- Vazio não é zero: campo de resultado nulo é "não informado".

-- ===== modelos de roteiro da pessoa (os prontos ficam nas traduções, não no banco) =====
create table public.script_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  hook       text not null default '' check (char_length(hook) <= 500),
  script     text not null default '' check (char_length(script) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index script_templates_user_idx on public.script_templates (user_id, created_at);

-- ===== séries (weekdays: 1 = segunda ... 7 = domingo) =====
create table public.content_series (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 80),
  platform       public.card_platform not null,
  -- sem chave estrangeira: apagar o modelo não mexe na série nem nos cartões
  template_ref   text check (template_ref ~ '^(ready:[a-z0-9-]{1,40}|own:[0-9a-f-]{36})$'),
  weekdays       smallint[] not null
                   check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  scheduled_time text check (scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (user_id, id)
);

create trigger script_templates_set_updated_at before update on public.script_templates
  for each row execute function public.set_updated_at();
create trigger content_series_set_updated_at before update on public.content_series
  for each row execute function public.set_updated_at();

-- tetos por pessoa; a trava faz dois inserts simultâneos contarem um depois do outro
create function public.enforce_template_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('script_templates:' || new.user_id::text, 0));
  if (select count(*) from public.script_templates where user_id = new.user_id) >= 50 then
    raise exception 'template_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create function public.enforce_series_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('content_series:' || new.user_id::text, 0));
  if (select count(*) from public.content_series where user_id = new.user_id) >= 20 then
    raise exception 'series_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_template_limit() from public, anon, authenticated, service_role;
revoke all on function public.enforce_series_limit() from public, anon, authenticated, service_role;
create trigger script_templates_limit before insert on public.script_templates
  for each row execute function public.enforce_template_limit();
create trigger content_series_limit before insert on public.content_series
  for each row execute function public.enforce_series_limit();

alter table public.script_templates enable row level security;
create policy script_templates_select on public.script_templates for select to authenticated
  using (user_id = (select auth.uid()));
create policy script_templates_insert on public.script_templates for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy script_templates_update on public.script_templates for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy script_templates_delete on public.script_templates for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.script_templates from public, anon, authenticated, service_role;
grant select, delete on public.script_templates to authenticated;

alter table public.content_series enable row level security;
create policy content_series_select on public.content_series for select to authenticated
  using (user_id = (select auth.uid()));
create policy content_series_insert on public.content_series for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy content_series_update on public.content_series for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy content_series_delete on public.content_series for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.content_series from public, anon, authenticated, service_role;
grant select, delete on public.content_series to authenticated;

grant insert (name, hook, script), update (name, hook, script) on public.script_templates to authenticated;
grant insert (name, platform, template_ref, weekdays, scheduled_time),
      update (name, platform, template_ref, weekdays, scheduled_time) on public.content_series to authenticated;

-- ===== cartões: vaga da série e resultado =====
alter table public.content_cards
  add column series_id        uuid,
  add column series_slot      date,
  add column template_ref     text check (template_ref ~ '^(ready:[a-z0-9-]{1,40}|own:[0-9a-f-]{36})$'),
  add column result_url       text check (char_length(result_url) <= 2000 and result_url ~ '^https://[^[:space:]]+$'),
  add column result_views     bigint check (result_views between 0 and 1000000000000),
  add column result_likes     bigint check (result_likes between 0 and 1000000000000),
  add column result_comments  bigint check (result_comments between 0 and 1000000000000),
  add column result_saves     bigint check (result_saves between 0 and 1000000000000),
  add column result_followers bigint check (result_followers between 0 and 1000000000000),
  -- (user_id, série): não dá para ligar o cartão à série de outra pessoa. Apagar a série só solta os cartões.
  add constraint content_cards_series_fk foreign key (user_id, series_id)
    references public.content_series (user_id, id) on delete set null (series_id),
  add constraint content_cards_series_slot_needed check (series_id is null or series_slot is not null),
  -- criar a mesma semana duas vezes não duplica (o site grava com "ignorar o que já existe")
  add constraint content_cards_series_slot_once unique (user_id, series_id, series_slot);

-- série e vaga só entram na criação; o modelo muda quando a pessoa aplica ou troca o roteiro
grant insert (series_id, series_slot, template_ref, result_url, result_views, result_likes, result_comments,
              result_saves, result_followers),
      update (template_ref, result_url, result_views, result_likes, result_comments, result_saves, result_followers)
  on public.content_cards to authenticated;

-- ===== conector: funções recriadas a partir da leva B (hora e versões continuam) =====
create or replace function public.mcp_card_json(c public.content_cards) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'platform', c.platform, 'status', c.status,
                            'scheduled_date', c.scheduled_date, 'record_date', c.record_date, 'scheduled_time', c.scheduled_time,
                            'version_of', c.version_of, 'hook', c.hook,
                            'series_id', c.series_id, 'template_ref', c.template_ref, 'result_url', c.result_url,
                            'result_views', c.result_views, 'result_likes', c.result_likes,
                            'result_comments', c.result_comments, 'result_saves', c.result_saves,
                            'result_followers', c.result_followers,
                            'script', c.script, 'caption', c.caption, 'notes', c.notes, 'position', c.position,
                            'source', c.source, 'created_at', c.created_at, 'updated_at', c.updated_at)
$$;

create or replace function public.mcp_parse_card(p_obj jsonb, p_where text, p_create boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  k      text;
  v_out  jsonb := '{}'::jsonb;
  v      jsonb;
  v_text text;
  v_num  numeric;
begin
  if p_obj is null or jsonb_typeof(p_obj) <> 'object' then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where;
  end if;
  for k in select jsonb_object_keys(p_obj) loop
    -- version_of só na criação; o resultado só na alteração
    if (k not in ('title','platform','status','scheduled_date','record_date','scheduled_time','version_of','hook','script','caption','notes')
        and (p_create or k not in ('result_url','result_views','result_likes','result_comments','result_saves','result_followers')))
       or (k = 'version_of' and not p_create) then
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
    if jsonb_typeof(v) <> 'string' or (v #>> '{}') not in ('tiktok','youtube','instagram','x','linkedin') then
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

  if p_obj ? 'record_date' then
    v := p_obj -> 'record_date';
    if jsonb_typeof(v) = 'null' then
      v_out := v_out || jsonb_build_object('record_date', null);
    elsif jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\d{4}-\d{2}-\d{2}$' then
      begin
        v_out := v_out || jsonb_build_object('record_date', to_char((v #>> '{}')::date, 'YYYY-MM-DD'));
      exception when others then
        raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.record_date';
      end;
    else
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.record_date';
    end if;
  end if;

  if p_obj ? 'scheduled_time' then
    v := p_obj -> 'scheduled_time';
    if jsonb_typeof(v) = 'null' then
      v_out := v_out || jsonb_build_object('scheduled_time', null);
    elsif jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      v_out := v_out || jsonb_build_object('scheduled_time', v #>> '{}');
    else
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.scheduled_time';
    end if;
  end if;

  if p_obj ? 'version_of' then
    v := p_obj -> 'version_of';
    if jsonb_typeof(v) = 'string'
       and (v #>> '{}') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      v_out := v_out || jsonb_build_object('version_of', v #>> '{}');
    elsif jsonb_typeof(v) <> 'null' then
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.version_of';
    end if;
  end if;

  foreach k in array array['hook','script','caption','notes'] loop
    if p_obj ? k then
      v_out := v_out || jsonb_build_object(k, public.mcp_text_field(p_obj, k, case k when 'hook' then 500
                 when 'script' then 20000 when 'caption' then 5000 else 10000 end, '', p_where));
    end if;
  end loop;

  if p_obj ? 'result_url' then
    v := p_obj -> 'result_url';
    if jsonb_typeof(v) = 'null' then
      v_out := v_out || jsonb_build_object('result_url', null);
    elsif jsonb_typeof(v) = 'string' and char_length(v #>> '{}') <= 2000 and (v #>> '{}') ~ '^https://[^[:space:]]+$' then
      v_out := v_out || jsonb_build_object('result_url', v #>> '{}');
    else
      raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.result_url';
    end if;
  end if;

  -- null limpa, ausente não mexe, 0 é zero
  foreach k in array array['result_views','result_likes','result_comments','result_saves','result_followers'] loop
    if p_obj ? k then
      v := p_obj -> k;
      if jsonb_typeof(v) = 'null' then
        v_out := v_out || jsonb_build_object(k, null);
        continue;
      end if;
      if jsonb_typeof(v) <> 'number' then
        raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.' || k;
      end if;
      v_num := (v #>> '{}')::numeric;
      if v_num <> trunc(v_num) or v_num < 0 or v_num > 1000000000000 then
        raise exception 'invalid_card' using errcode = '22023', detail = p_where || '.' || k;
      end if;
      v_out := v_out || jsonb_build_object(k, v_num::bigint);
    end if;
  end loop;

  return v_out;
end;
$$;

create or replace function public.mcp_update_card(p_token text, p_card_id uuid, p_patch jsonb) returns jsonb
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
         record_date    = case when v_p ? 'record_date' then (v_p ->> 'record_date')::date else c.record_date end,
         scheduled_time = case when v_p ? 'scheduled_time' then v_p ->> 'scheduled_time' else c.scheduled_time end,
         result_url     = case when v_p ? 'result_url' then (v_p ->> 'result_url') else c.result_url end,
         result_views   = case when v_p ? 'result_views' then (v_p ->> 'result_views')::bigint else c.result_views end,
         result_likes   = case when v_p ? 'result_likes' then (v_p ->> 'result_likes')::bigint else c.result_likes end,
         result_comments = case when v_p ? 'result_comments' then (v_p ->> 'result_comments')::bigint else c.result_comments end,
         result_saves   = case when v_p ? 'result_saves' then (v_p ->> 'result_saves')::bigint else c.result_saves end,
         result_followers = case when v_p ? 'result_followers' then (v_p ->> 'result_followers')::bigint else c.result_followers end,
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
  -- hora nova em cartão que termina sem dia: recusa (o erro desfaz o update)
  if v_p ->> 'scheduled_time' is not null and v_c.scheduled_date is null then
    raise exception 'invalid_card' using errcode = '22023', detail = 'patch.scheduled_time';
  end if;
  return public.mcp_card_json(v_c);
end;
$$;

create or replace function public.mcp_list_cards(p_token text, p_status text default null, p_platform text default null,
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
  if p_platform is not null and p_platform not in ('tiktok','youtube','instagram','x','linkedin') then
    raise exception 'invalid_filter' using errcode = '22023', detail = 'platform';
  end if;
  return coalesce((
    select jsonb_agg(public.mcp_card_json(c) || jsonb_build_object('series_name', s.name, 'images', coalesce((
             select jsonb_agg(jsonb_build_object('name', coalesce(u.name, regexp_replace(o.name, '^.*/', '')),
                                                 'mime_type', coalesce(o.metadata ->> 'mimetype', ''),
                                                 'size_bytes', coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0),
                                                 'is_cover', o.rn = 1)
                              order by o.name)
               from (select x.name, x.metadata, row_number() over (order by x.name) as rn
                       from storage.objects x
                      where x.bucket_id = 'card-images'
                        and starts_with(x.name, c.user_id::text || '/' || c.id::text || '/')
                        and x.name not like '%/.emptyFolderPlaceholder') o
               left join public.mcp_image_uploads u on u.path = o.name and u.used_at is not null), '[]'::jsonb))
             order by c.status, c.position)
      from (select * from public.content_cards c
             where c.user_id = v_uid
               and (p_status is null or c.status = p_status::public.card_status)
               and (p_platform is null or c.platform = p_platform::public.card_platform)
               and (p_from is null or c.scheduled_date >= p_from)
               and (p_to is null or c.scheduled_date <= p_to)
             order by c.status, c.position
             limit v_lim) c
      -- o nome só vem se a série for da mesma pessoa
      left join public.content_series s on s.id = c.series_id and s.user_id = c.user_id
  ), '[]'::jsonb);
end;
$$;
