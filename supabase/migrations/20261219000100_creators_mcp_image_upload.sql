-- Claude anexa imagens a cartões pelo MCP (docs/planos/criadores-imagens.md §10, caminho A), SEM service role e SEM chave nova.
--
-- Fluxo (o servidor do studio só usa a chave publishable, papel `anon`):
--   1. mcp_reserve_card_image(token, card, mime, size, name): valida o token, o cartão do dono, o tipo e o tamanho,
--      o teto de 10 imagens por cartão e de 60 reservas por hora. Grava a reserva (caminho gerado pelo BANCO,
--      validade de 5 min, uso único) e devolve {id, path}.
--   2. O studio sobe os bytes em `card-images/<path>` com `x-upsert: false`. A política abaixo (`to anon`, só INSERT)
--      deixa o Storage aceitar SOMENTE esse caminho exato, com o tipo reservado e tamanho até o reservado, enquanto
--      a reserva está válida. Qualquer outra coisa (outro caminho, reserva vencida ou usada, outro tipo, maior)
--      é recusada pelo RLS. `anon` não ganha select, update nem delete no Storage.
--   3. mcp_confirm_card_image(token, id): confere em storage.objects o arquivo real (existe, tipo, tamanho) e marca
--      a reserva como usada.
-- Risco aceito: quem tem o token consegue reservar e subir direto, sem a checagem de bytes do studio. Mas o token já
-- é o dono, e o arquivo cai só na pasta privada dele (o bucket continua limitado a 10 MB e jpg/png/webp/gif).
--
-- A tabela é só do banco: RLS ligado, sem nenhuma política e sem nenhum grant (só as funções security definer abaixo).
-- Nenhum caminho, nome de arquivo ou segredo vai para log.
create table public.mcp_image_uploads (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  card_id    uuid not null references public.content_cards (id) on delete cascade,
  path       text not null unique,
  mime_type  text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  name       text check (name is null or char_length(name) between 1 and 120),
  used_at    timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes'
);
create index mcp_image_uploads_user_time_idx on public.mcp_image_uploads (user_id, created_at);
create index mcp_image_uploads_card_idx on public.mcp_image_uploads (card_id) where used_at is null;
alter table public.mcp_image_uploads enable row level security;
revoke all on public.mcp_image_uploads from public, anon, authenticated, service_role;

-- Decide se o Storage pode gravar `p_name` para o papel anon. O storage-api passa em `p_metadata` o tipo e o tamanho
-- (`mimetype`, `contentLength` e/ou `size`). Se não vier tamanho ou tipo, recusa.
create function public.mcp_image_upload_allowed(p_name text, p_metadata jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_r   public.mcp_image_uploads;
  v_len bigint;
  v_sz  bigint;
begin
  if p_name is null or p_metadata is null then return false; end if;
  select * into v_r from public.mcp_image_uploads u where u.path = p_name;
  if v_r.id is null or v_r.used_at is not null or v_r.expires_at <= now() then return false; end if;
  if p_metadata ->> 'mimetype' is distinct from v_r.mime_type then return false; end if;
  -- números só em texto de dígitos (evita erro de cast e valores estranhos)
  if coalesce(p_metadata ->> 'contentLength', '') ~ '^[0-9]{1,12}$' then v_len := (p_metadata ->> 'contentLength')::bigint; end if;
  if coalesce(p_metadata ->> 'size', '') ~ '^[0-9]{1,12}$' then v_sz := (p_metadata ->> 'size')::bigint; end if;
  if v_len is null and v_sz is null then return false; end if;
  if coalesce(v_len, 0) > v_r.size_bytes or coalesce(v_sz, 0) > v_r.size_bytes then return false; end if;
  -- o arquivo ainda não existe (ninguém sobrescreve; sem política de update)
  return not exists (select 1 from storage.objects o where o.bucket_id = 'card-images' and o.name = p_name);
end;
$$;
revoke all on function public.mcp_image_upload_allowed(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.mcp_image_upload_allowed(text, jsonb) to anon;

create policy card_images_obj_insert_mcp on storage.objects for insert to anon
  with check (bucket_id = 'card-images' and public.mcp_image_upload_allowed(name, metadata));

-- Limpa o texto do nome do arquivo: só o último trecho (sem pasta), sem controle, até 120 caracteres.
create function public.mcp_image_clean_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '^.*[/\\]', ''),
                                          '[\x00-\x1f\x7f-\x9f]', '', 'g')), 120), '')
$$;
revoke all on function public.mcp_image_clean_name(text) from public, anon, authenticated, service_role;

create function public.mcp_reserve_card_image(p_token text, p_card_id uuid, p_mime text, p_size bigint, p_name text default null)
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

create function public.mcp_confirm_card_image(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.mcp_auth(p_token);
  v_r   public.mcp_image_uploads;
  v_o   jsonb;
  v_sz  bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('mcp_image:' || v_uid::text, 0));
  select * into v_r from public.mcp_image_uploads u where u.id = p_id and u.user_id = v_uid;
  if v_r.id is null then
    raise exception 'upload_not_found' using errcode = 'P0002';
  end if;
  select o.metadata into v_o from storage.objects o where o.bucket_id = 'card-images' and o.name = v_r.path;
  if v_o is null then
    raise exception 'upload_missing' using errcode = 'P0002';
  end if;
  v_sz := coalesce(nullif(v_o ->> 'size', '')::bigint, nullif(v_o ->> 'contentLength', '')::bigint);
  if v_o ->> 'mimetype' is distinct from v_r.mime_type or v_sz is null or v_sz < 1 or v_sz > v_r.size_bytes then
    raise exception 'invalid_image' using errcode = '22023', detail = 'upload';
  end if;
  update public.mcp_image_uploads set used_at = coalesce(used_at, now()) where id = v_r.id;
  return jsonb_build_object(
    'name', coalesce(v_r.name, regexp_replace(v_r.path, '^.*/', '')),
    'mime_type', v_r.mime_type, 'size_bytes', v_sz,
    'is_cover', not exists (select 1 from storage.objects o
                             where o.bucket_id = 'card-images' and o.name < v_r.path
                               and starts_with(o.name, v_uid::text || '/' || v_r.card_id::text || '/')));
end;
$$;

revoke all on function public.mcp_reserve_card_image(text, uuid, text, bigint, text) from public, anon, authenticated, service_role;
revoke all on function public.mcp_confirm_card_image(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.mcp_reserve_card_image(text, uuid, text, bigint, text) to anon, authenticated;
grant execute on function public.mcp_confirm_card_image(text, uuid) to anon, authenticated;
