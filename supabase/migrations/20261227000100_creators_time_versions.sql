-- Leva B (Otto): hora de publicar e versões do mesmo conteúdo para outras redes. Aditiva: duas colunas nulas.
-- scheduled_time é texto "HH:MM", a hora do relógio da pessoa, sem fuso (o tipo `time` voltaria como 14:30:00 e o
-- editor acharia que o cartão mudou). version_of é o id do cartão original, sem chave estrangeira de propósito: apagar
-- qualquer um, até o original, não mexe nos outros. O RLS de linha não muda.
alter table public.content_cards
  add column scheduled_time text check (scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column version_of uuid;

create index content_cards_version_idx on public.content_cards (user_id, version_of) where version_of is not null;

-- version_of só entra na criação: sem grant de update
grant insert (scheduled_time, version_of), update (scheduled_time) on public.content_cards to authenticated;

-- Sem dia não há hora. Gatilho e não CHECK: o site e o conector antigos mandam só `scheduled_date: null`.
create function public.content_cards_time_needs_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.scheduled_date is null then new.scheduled_time := null; end if;
  return new;
end;
$$;
revoke all on function public.content_cards_time_needs_date() from public, anon, authenticated, service_role;
create trigger content_cards_time_needs_date before insert or update on public.content_cards
  for each row execute function public.content_cards_time_needs_date();

create or replace function public.mcp_card_json(c public.content_cards) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'platform', c.platform, 'status', c.status,
                            'scheduled_date', c.scheduled_date, 'record_date', c.record_date, 'scheduled_time', c.scheduled_time,
                            'version_of', c.version_of, 'hook', c.hook,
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
begin
  if p_obj is null or jsonb_typeof(p_obj) <> 'object' then
    raise exception 'invalid_card' using errcode = '22023', detail = p_where;
  end if;
  for k in select jsonb_object_keys(p_obj) loop
    -- version_of só na criação
    if k not in ('title','platform','status','scheduled_date','record_date','scheduled_time','version_of','hook','script','caption','notes')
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

  return v_out;
end;
$$;

create or replace function public.mcp_create_cards(p_token text, p_cards jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := public.mcp_auth(p_token);
  v_n    int;
  i      int;
  v_p    jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_c    public.content_cards;
  v_group uuid;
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
    -- o gatilho zeraria a hora calado: para o Claude, hora sem dia é erro
    if v_p ->> 'scheduled_time' is not null and v_p ->> 'scheduled_date' is null then
      raise exception 'invalid_card' using errcode = '22023', detail = 'cards[' || i || '].scheduled_time';
    end if;
    -- versão de outra rede: o grupo é o do cartão indicado; inexistente e de outra pessoa dão a mesma resposta
    v_group := null;
    if v_p ? 'version_of' then
      select coalesce(c.version_of, c.id) into v_group from public.content_cards c
       where c.id = (v_p ->> 'version_of')::uuid and c.user_id = v_uid;
      if v_group is null then
        raise exception 'invalid_card' using errcode = '22023', detail = 'cards[' || i || '].version_of';
      end if;
    end if;
    insert into public.content_cards (user_id, title, platform, status, scheduled_date, record_date, scheduled_time, version_of, hook, script, caption, notes, source)
    values (v_uid, v_p ->> 'title', (v_p ->> 'platform')::public.card_platform,
            coalesce(v_p ->> 'status', 'idea')::public.card_status, (v_p ->> 'scheduled_date')::date, (v_p ->> 'record_date')::date,
            v_p ->> 'scheduled_time', v_group,
            coalesce(v_p ->> 'hook', ''), coalesce(v_p ->> 'script', ''), coalesce(v_p ->> 'caption', ''),
            coalesce(v_p ->> 'notes', ''), 'mcp')
    returning * into v_c;
    v_rows := v_rows || jsonb_build_array(public.mcp_card_json(v_c));
  end loop;
  return v_rows;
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
