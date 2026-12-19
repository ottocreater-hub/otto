-- LinkedIn como rede dos cartões (pedido do dono). Aditiva: o enum ganha um valor no fim e as duas funções
-- que validam a rede (mcp_parse_card: criar/atualizar; mcp_list_cards: filtro) passam a aceitá-lo.
-- Cartões existentes e as demais funções não mudam. A tabela de imagens (v1) não guarda rede.
alter type public.card_platform add value if not exists 'linkedin';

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

  foreach k in array array['hook','script','caption','notes'] loop
    if p_obj ? k then
      v_out := v_out || jsonb_build_object(k, public.mcp_text_field(p_obj, k, case k when 'hook' then 500
                 when 'script' then 20000 when 'caption' then 5000 else 10000 end, '', p_where));
    end if;
  end loop;

  return v_out;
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
    select jsonb_agg(public.mcp_card_json(c) || jsonb_build_object('images', coalesce((
             select jsonb_agg(jsonb_build_object('name', i.name, 'mime_type', i.mime_type,
                                                 'size_bytes', i.size_bytes, 'is_cover', i.is_cover)
                              order by i.position, i.created_at)
               from public.card_images i where i.card_id = c.id and i.status = 'ready'), '[]'::jsonb))
             order by c.status, c.position)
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
