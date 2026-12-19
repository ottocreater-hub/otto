-- mcp_list_cards: as imagens vêm de storage.objects (a fonte da verdade da v0: o navegador e o MCP gravam direto no
-- bucket `card-images/<user>/<cartão>/...`). Antes liam a tabela card_images da v1, que a v0 não usa. A capa é a
-- primeira por nome (mesma regra da web). O nome mostrado é o do arquivo original quando veio pelo MCP
-- (mcp_image_uploads, já confirmado); senão o nome do objeto. Nunca devolve o caminho nem a URL.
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
  ), '[]'::jsonb);
end;
$$;
