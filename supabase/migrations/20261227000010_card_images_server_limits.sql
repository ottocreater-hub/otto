-- Volta a cobrar no SERVIDOR os limites de imagem dos cartões: 10 por cartão e 500 MB por pessoa.
--
-- O envio direto do navegador (20261217000200) só conferia a pasta do dono. A regra fica num gatilho de INSERT em
-- storage.objects, e não numa política, porque o storage-api grava o arquivo final como dono do banco (sem RLS):
--   - o gatilho roda nessa gravação, com o tamanho REAL do arquivo (`metadata.size`, medido pelo Storage), e também na
--     sondagem feita antes do envio (ainda sem `size`: ali só barra cartão cheio ou quem já passou do espaço);
--   - vale para todo caminho que cria arquivo (envio comum, link assinado, envio em partes, cópia, Claude);
--   - uma trava por pessoa, até o fim da transação, faz envios ao mesmo tempo contarem um de cada vez.
-- Nada existente muda nem é apagado: quem já passou do limite só não envia mais (até excluir o bastante).
-- 42501 = o Storage devolve 403 com a mensagem (`image_limit_reached` / `storage_quota_reached`).

-- Bytes reais da pessoa no bucket (pasta `<uid>/`), sem contar `p_skip`. Só para as funções abaixo.
create function public.card_images_used_bytes(p_uid text, p_skip text default null) returns bigint
language sql set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^[0-9]{1,12}$' then (o.metadata ->> 'size')::bigint end), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'card-images'
     and o.name collate "C" >= p_uid || '/' and o.name collate "C" < p_uid || '0' -- '0' vem logo depois de '/'
     and o.name is distinct from p_skip
$$;
revoke all on function public.card_images_used_bytes(text, text) from public, anon, authenticated, service_role;

create function public.card_images_enforce_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  text := split_part(new.name, '/', 1);
  v_card text := split_part(new.name, '/', 2);
  v_size bigint := 0;
begin
  if coalesce(new.metadata ->> 'size', '') ~ '^[0-9]{1,12}$' then v_size := (new.metadata ->> 'size')::bigint; end if;
  -- cada consulta abaixo vê o que as transações anteriores desta pessoa já gravaram
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid, 0));
  if new.name like '%/%/%' and (
       select count(*) from storage.objects o
        where o.bucket_id = 'card-images'
          and o.name collate "C" >= v_uid || '/' || v_card || '/' and o.name collate "C" < v_uid || '/' || v_card || '0'
          and o.name <> new.name
          and o.name not like '%/.emptyFolderPlaceholder') >= 10 then
    raise exception 'image_limit_reached' using errcode = '42501';
  end if;
  if public.card_images_used_bytes(v_uid, new.name) + v_size > 524288000 then
    raise exception 'storage_quota_reached' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.card_images_enforce_limits() from public, anon, authenticated, service_role;

create trigger card_images_limits_before_insert before insert on storage.objects
  for each row when (new.bucket_id = 'card-images') execute function public.card_images_enforce_limits();

-- A reserva do Claude passa a recusar também por espaço, antes de o arquivo ser enviado (o gatilho é a garantia).
create or replace function public.mcp_reserve_card_image(p_token text, p_card_id uuid, p_mime text, p_size bigint, p_name text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := public.mcp_auth(p_token);
  v_ext  text;
  v_path text;
  v_id   uuid;
begin
  if p_mime is null or p_mime not in ('image/jpeg', 'image/png', 'image/webp', 'image/gif') then
    raise exception 'invalid_image' using errcode = '22023', detail = 'mime_type';
  end if;
  if p_size is null or p_size < 1 or p_size > 10485760 then
    raise exception 'invalid_image' using errcode = '22023', detail = 'size_bytes';
  end if;
  if p_card_id is null or not exists (select 1 from public.content_cards c where c.id = p_card_id and c.user_id = v_uid) then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mcp_image:' || v_uid::text, 0));
  -- faxina: reservas de mais de 1 dia deste usuário (a janela de limite é de 1 hora)
  delete from public.mcp_image_uploads where user_id = v_uid and created_at < now() - interval '1 day';
  if (select count(*) from public.mcp_image_uploads where user_id = v_uid and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  -- 10 por cartão: arquivos que já estão no Storage + reservas ainda abertas (sem arquivo ainda)
  if (select count(*) from storage.objects o
       where o.bucket_id = 'card-images' and starts_with(o.name, v_uid::text || '/' || p_card_id::text || '/'))
   + (select count(*) from public.mcp_image_uploads u
       where u.card_id = p_card_id and u.used_at is null and u.expires_at > now()
         and not exists (select 1 from storage.objects o where o.bucket_id = 'card-images' and o.name = u.path)) >= 10 then
    raise exception 'image_limit_reached' using errcode = 'P0001';
  end if;
  if public.card_images_used_bytes(v_uid::text) + p_size > 524288000 then
    raise exception 'storage_quota_reached' using errcode = 'P0001';
  end if;
  v_ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' else 'gif' end;
  -- mesmo formato da web: <user>/<cartão>/<15 dígitos de ms>-<8 hex>.<ext> (ordenar por nome = ordem de envio)
  v_path := v_uid::text || '/' || p_card_id::text || '/'
         || lpad((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 15, '0')
         || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || '.' || v_ext;
  insert into public.mcp_image_uploads (user_id, card_id, path, mime_type, size_bytes, name)
  values (v_uid, p_card_id, v_path, p_mime, p_size, public.mcp_image_clean_name(p_name))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'path', v_path, 'expires_in_s', 300);
end;
$$;
