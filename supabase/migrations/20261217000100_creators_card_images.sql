-- Imagens nos cartões do Dino Studio (docs/planos/criadores-imagens.md, seção 2).
-- Aditiva: não toca nas tabelas do scanner nem nas políticas do bucket `scan-artifacts`.
--
-- Modelo de acesso:
--  - card_images: o dono lê só as imagens `ready`. Ninguém tem insert/update/delete direto: tudo por RPC
--    (security definer, search_path vazio, só `authenticated`). Os caminhos no Storage são gerados pelo banco.
--  - Storage (bucket privado `card-images`): o dono lê e apaga os próprios arquivos; só SOBE um arquivo se existir
--    uma reserva `pending` dele com aquele caminho; ninguém sobrescreve (sem política de update).
--  - Tetos (10 por cartão, 10 MB, 500 MB por usuário medidos pelos bytes REAIS do Storage, 200 envios por hora)
--    valem no banco, não só na rota. `packages/shared/src/creators.ts` espelha os números (IMAGE_LIMITS).
--  - O Postgres local bloqueia `delete` direto em storage.objects: o arquivo só sai pela API do Storage. Por isso o
--    trigger de `card_images` grava os caminhos numa fila (`card_image_cleanup`) que o próprio dono drena.

-- ===== imagens =====
create table public.card_images (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id      uuid not null references public.content_cards(id) on delete cascade,
  storage_path text not null unique,
  thumb_path   text not null unique,
  -- nome original já limpo (sem barras nem caracteres de controle), só para exibir
  name         text not null check (char_length(name) between 1 and 120),
  mime_type    text not null check (mime_type in ('image/jpeg','image/png','image/webp','image/gif')),
  size_bytes   bigint not null check (size_bytes between 1 and 10485760),
  width        int not null check (width between 1 and 100000),
  height       int not null check (height between 1 and 100000),
  is_cover     boolean not null default false,
  position     double precision not null default extract(epoch from clock_timestamp()),
  status       text not null default 'pending' check (status in ('pending','ready')),
  created_at   timestamptz not null default now(),
  -- capa só em imagem pronta
  check (not is_cover or status = 'ready')
);
create index card_images_card_idx on public.card_images (card_id, status, position);
create index card_images_user_pending_idx on public.card_images (user_id, created_at) where status = 'pending';
-- uma capa por cartão
create unique index card_images_one_cover_idx on public.card_images (card_id) where is_cover;

alter table public.card_images enable row level security;
create policy card_images_select on public.card_images for select to authenticated
  using (user_id = (select auth.uid()) and status = 'ready');

revoke all on public.card_images from public, anon, authenticated, service_role;
grant select on public.card_images to authenticated;

-- ===== fila de limpeza =====
-- Sem chave estrangeira para auth.users de propósito: ao apagar a conta, os caminhos continuam na fila (lacuna
-- aceita na v1: sem dono vivo para drenar; vira job de admin, como o scanner hoje).
create table public.card_image_cleanup (
  user_id    uuid not null,
  path       text primary key,
  created_at timestamptz not null default now()
);
create index card_image_cleanup_user_idx on public.card_image_cleanup (user_id, created_at);

alter table public.card_image_cleanup enable row level security;
create policy card_image_cleanup_select on public.card_image_cleanup for select to authenticated
  using (user_id = (select auth.uid()));
create policy card_image_cleanup_delete on public.card_image_cleanup for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.card_image_cleanup from public, anon, authenticated, service_role;
grant select, delete on public.card_image_cleanup to authenticated;

-- Apagou a imagem (direto, por cartão ou por conta): os dois arquivos entram na fila.
create function public.card_images_enqueue_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.card_image_cleanup (user_id, path)
  values (old.user_id, old.storage_path), (old.user_id, old.thumb_path)
  on conflict (path) do nothing;
  return old;
end;
$$;
revoke all on function public.card_images_enqueue_cleanup() from public, anon, authenticated, service_role;
create trigger card_images_cleanup_after_delete after delete on public.card_images
  for each row execute function public.card_images_enqueue_cleanup();

-- Registro dos envios por hora. Separado de card_images porque apagar a imagem não pode zerar o ritmo.
create table public.card_image_reserve_log (
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index card_image_reserve_log_idx on public.card_image_reserve_log (user_id, created_at);
alter table public.card_image_reserve_log enable row level security;
revoke all on public.card_image_reserve_log from public, anon, authenticated, service_role;

-- ===== bucket e políticas =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-images', 'card-images', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

-- Bytes reais do usuário no bucket (o que o Storage gravou, não o que o cliente declarou).
create function public.card_images_real_bytes(p_uid uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when o.metadata ->> 'size' ~ '^\d{1,12}$' then (o.metadata ->> 'size')::bigint else 0 end), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'card-images' and starts_with(o.name, p_uid::text || '/')
$$;
revoke all on function public.card_images_real_bytes(uuid) from public, anon, authenticated, service_role;

-- Existe reserva pendente do usuário logado para este caminho? (usada pela política de insert do Storage)
create function public.card_image_upload_allowed(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.card_images i
     where i.user_id = (select auth.uid()) and i.status = 'pending'
       and (i.storage_path = p_name or i.thumb_path = p_name))
$$;
revoke all on function public.card_image_upload_allowed(text) from public, anon, authenticated, service_role;
grant execute on function public.card_image_upload_allowed(text) to authenticated;

create policy card_images_obj_select on storage.objects for select to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy card_images_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy card_images_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.card_image_upload_allowed(name));
-- Sem política de update: ninguém sobrescreve (o envio é sempre com upsert false).

-- ===== RPCs =====
-- Reserva o envio de uma imagem. Devolve {id, storage_path, thumb_path}.
create function public.reserve_card_image(p_card_id uuid, p_mime text, p_size bigint, p_name text,
                                          p_width int, p_height int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_id      uuid := gen_random_uuid();
  v_name    text;
  v_ext     text;
  v_base    text;
  v_pending bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.content_cards where id = p_card_id and user_id = v_uid) then
    raise exception 'card_not_found' using errcode = 'P0002';
  end if;

  v_ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
                       when 'image/webp' then 'webp' when 'image/gif' then 'gif' end;
  if v_ext is null or p_size is null or p_size not between 1 and 10485760
     or p_width is null or p_width not between 1 and 100000
     or p_height is null or p_height not between 1 and 100000 then
    raise exception 'invalid_image' using errcode = '22023';
  end if;

  -- nome só para exibir: sem barras, sem controle (inclui direção de texto invertida), até 120
  v_name := btrim(regexp_replace(coalesce(p_name, ''),
                                 '[[:cntrl:]/\\‎‏‪-‮⁦-⁩]+', '', 'g'));
  v_name := left(v_name, 120);
  if v_name = '' then v_name := 'image'; end if;

  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));

  -- reservas que ninguém concluiu em 15 min saem (o trigger põe os arquivos, se houver, na fila)
  delete from public.card_images
   where user_id = v_uid and status = 'pending' and created_at < now() - interval '15 minutes';
  delete from public.card_image_reserve_log where user_id = v_uid and created_at < now() - interval '1 day';

  if (select count(*) from public.card_images where card_id = p_card_id) >= 10 then
    raise exception 'image_limit_reached' using errcode = 'P0001';
  end if;

  -- reservas ainda sem arquivo contam pelo tamanho declarado; as com arquivo já estão nos bytes reais
  select coalesce(sum(i.size_bytes), 0) into v_pending
    from public.card_images i
   where i.user_id = v_uid and i.status = 'pending'
     and not exists (select 1 from storage.objects o
                      where o.bucket_id = 'card-images' and o.name = i.storage_path);
  if public.card_images_real_bytes(v_uid) + v_pending + p_size > 524288000 then
    raise exception 'storage_quota_reached' using errcode = 'P0001';
  end if;

  if (select count(*) from public.card_image_reserve_log
       where user_id = v_uid and created_at > now() - interval '1 hour') >= 200 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.card_image_reserve_log (user_id) values (v_uid);

  v_base := v_uid::text || '/' || p_card_id::text || '/' || v_id::text;
  insert into public.card_images (id, user_id, card_id, storage_path, thumb_path, name, mime_type, size_bytes,
                                  width, height)
  values (v_id, v_uid, p_card_id, v_base || '.' || v_ext, v_base || '.thumb.webp', v_name, p_mime, p_size,
          p_width, p_height);

  return jsonb_build_object('id', v_id, 'storage_path', v_base || '.' || v_ext,
                            'thumb_path', v_base || '.thumb.webp');
end;
$$;

-- Confere o que o Storage realmente gravou e libera a imagem. Qualquer divergência: invalid_image (a rota apaga).
create function public.confirm_card_image(p_id uuid) returns public.card_images
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_img   public.card_images;
  v_o     jsonb;
  v_t     jsonb;
  v_size  bigint;
  v_tsize bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));

  select * into v_img from public.card_images where id = p_id and user_id = v_uid and status = 'pending';
  if v_img.id is null then
    raise exception 'invalid_image' using errcode = '22023';
  end if;

  select o.metadata into v_o from storage.objects o where o.bucket_id = 'card-images' and o.name = v_img.storage_path;
  select o.metadata into v_t from storage.objects o where o.bucket_id = 'card-images' and o.name = v_img.thumb_path;
  if v_o is null or v_t is null then
    raise exception 'invalid_image' using errcode = '22023';
  end if;
  v_size  := case when v_o ->> 'size' ~ '^\d{1,12}$' then (v_o ->> 'size')::bigint end;
  v_tsize := case when v_t ->> 'size' ~ '^\d{1,12}$' then (v_t ->> 'size')::bigint end;
  if v_size is null or v_size not between 1 and 10485760
     or v_o ->> 'mimetype' is distinct from v_img.mime_type
     or v_t ->> 'mimetype' is distinct from 'image/webp'
     or v_tsize is null or v_tsize not between 1 and 1048576 then
    raise exception 'invalid_image' using errcode = '22023';
  end if;
  if public.card_images_real_bytes(v_uid) > 524288000 then
    raise exception 'storage_quota_reached' using errcode = 'P0001';
  end if;

  -- grava o tamanho REAL; a 1ª imagem pronta do cartão vira a capa
  update public.card_images i
     set status = 'ready',
         size_bytes = v_size,
         position = extract(epoch from clock_timestamp()),
         is_cover = not exists (select 1 from public.card_images c where c.card_id = i.card_id and c.is_cover)
   where i.id = v_img.id
  returning i.* into v_img;
  return v_img;
end;
$$;

-- Apaga a imagem (o trigger põe os arquivos na fila). Se era a capa, a pronta mais antiga assume.
create function public.delete_card_image(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_card  uuid;
  v_cover boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));
  delete from public.card_images where id = p_id and user_id = v_uid
  returning card_id, is_cover into v_card, v_cover;
  if v_card is null then
    return false;
  end if;
  if v_cover then
    update public.card_images set is_cover = true
     where id = (select id from public.card_images
                  where card_id = v_card and status = 'ready' order by created_at, id limit 1);
  end if;
  return true;
end;
$$;

-- Troca a capa do cartão (só imagem pronta, do próprio usuário). false se não existe ou ainda não está pronta.
create function public.set_card_cover(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_card uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('card_images:' || v_uid::text, 0));
  select card_id into v_card from public.card_images where id = p_id and user_id = v_uid and status = 'ready';
  if v_card is null then
    return false;
  end if;
  update public.card_images set is_cover = false where card_id = v_card and is_cover and id <> p_id;
  update public.card_images set is_cover = true where id = p_id;
  return true;
end;
$$;

-- Espaço usado (bytes reais no Storage) e teto, para o aviso de espaço quase cheio.
create function public.card_images_usage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  return jsonb_build_object('used_bytes', public.card_images_real_bytes(v_uid), 'limit_bytes', 524288000);
end;
$$;

revoke all on function public.reserve_card_image(uuid, text, bigint, text, int, int) from public, anon, authenticated, service_role;
revoke all on function public.confirm_card_image(uuid) from public, anon, authenticated, service_role;
revoke all on function public.delete_card_image(uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_card_cover(uuid) from public, anon, authenticated, service_role;
revoke all on function public.card_images_usage() from public, anon, authenticated, service_role;
grant execute on function public.reserve_card_image(uuid, text, bigint, text, int, int) to authenticated;
grant execute on function public.confirm_card_image(uuid) to authenticated;
grant execute on function public.delete_card_image(uuid) to authenticated;
grant execute on function public.set_card_cover(uuid) to authenticated;
grant execute on function public.card_images_usage() to authenticated;

-- ===== MCP: a lista de cartões ganha `images` (só leitura; sem id, caminho nem URL) =====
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
  if p_platform is not null and p_platform not in ('tiktok','youtube','instagram','x') then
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
