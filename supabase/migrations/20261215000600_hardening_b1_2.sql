-- Dino B1.2: hardening do banco (plano semana 1, seções 7.4-10 e 7.5)

-- 1) cancel_scan não reescreve um pedido de cancelamento já feito
create or replace function public.cancel_scan(p_scan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.scans s
     set cancel_requested_at = coalesce(s.cancel_requested_at, now()),
         status      = case when s.status = 'queued' then 'cancelled'::public.scan_status else s.status end,
         finished_at = case when s.status = 'queued' then now() else s.finished_at end
   where s.id = p_scan_id
     and s.user_id = auth.uid()
     and s.status in ('queued','validating','running','analyzing');
  if not found then
    raise exception 'scan_not_cancellable' using errcode = 'P0001';
  end if;
end;
$$;

-- 2) lease: nulo ou fora de 10..900 segundos é erro (22023). Antes, NULL deixava
--    lease_expires_at nulo e o scan nunca voltava para a fila.
create or replace function public.claim_next_scan(p_worker_id text, p_lease_seconds int default 120)
returns setof public.scans
language plpgsql security definer set search_path = '' as $$
begin
  if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 900 then
    raise exception 'invalid_lease_seconds' using errcode = '22023';
  end if;

  return query
  update public.scans s
     set status           = 'validating',
         locked_by        = p_worker_id,
         lease_expires_at = now() + make_interval(secs => p_lease_seconds),
         attempts         = s.attempts + 1,
         started_at       = coalesce(s.started_at, now())
   where s.id = (
     select q.id from public.scans q
      where q.cancel_requested_at is null
        and q.attempts < 3
        and (q.status = 'queued'
             or (q.status in ('validating','running','analyzing') and q.lease_expires_at < now()))
      order by q.created_at
      for update skip locked
      limit 1)
  returning s.*;
end;
$$;

create or replace function public.extend_scan_lease(p_scan_id uuid, p_worker_id text, p_lease_seconds int default 120)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  if p_lease_seconds is null or p_lease_seconds < 10 or p_lease_seconds > 900 then
    raise exception 'invalid_lease_seconds' using errcode = '22023';
  end if;

  update public.scans s
     set lease_expires_at = now() + make_interval(secs => p_lease_seconds)
   where s.id = p_scan_id and s.locked_by = p_worker_id
     and s.status in ('validating','running','analyzing')
     and s.cancel_requested_at is null
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

-- 3) base_url: sem barra invertida, espaço nem caracteres de controle (alinha com a camada 1 em @dino/shared)
alter table public.projects drop constraint projects_base_url_check;
alter table public.projects add constraint projects_base_url_check check (
  char_length(base_url) <= 2048
  and base_url ~ '^https?://[^\s/?#@]+([/?#][^\s]*)?$'
  and base_url !~ '[[:cntrl:][:space:]\\]'
);

-- 4) set_updated_at é só função de trigger: ninguém da API precisa executá-la
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 5) sequences novas (criadas pelo postgres) nascem sem acesso para a API
alter default privileges in schema public
  revoke all on sequences from anon, authenticated, service_role;
