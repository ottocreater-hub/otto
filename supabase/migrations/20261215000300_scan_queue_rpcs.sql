-- Dino: fila em Postgres com FOR UPDATE SKIP LOCKED e lease (plano semana 1, seção 3.3, decisão D3)

-- Usuário pede um scan. Única forma de criar linha em scans pelo cliente.
create function public.request_scan(p_project_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_url  text;
  v_id   uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select p.base_url into v_url
  from public.projects p
  where p.id = p_project_id and p.user_id = v_uid;
  if v_url is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.scans s
      where s.user_id = v_uid and s.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;

-- Usuário cancela. Em fila: cancela na hora. Em execução: marca pedido e o worker encerra.
create function public.cancel_scan(p_scan_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.scans s
     set cancel_requested_at = now(),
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

-- Worker pega o próximo item (também recupera leases vencidos, até 3 tentativas).
create function public.claim_next_scan(p_worker_id text, p_lease_seconds int default 120)
returns setof public.scans
language plpgsql security definer set search_path = '' as $$
begin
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

-- Heartbeat. Retorna false se o worker perdeu o lock ou se houve pedido de cancelamento.
create function public.extend_scan_lease(p_scan_id uuid, p_worker_id text, p_lease_seconds int default 120)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  update public.scans s
     set lease_expires_at = now() + make_interval(secs => p_lease_seconds)
   where s.id = p_scan_id and s.locked_by = p_worker_id
     and s.status in ('validating','running','analyzing')
     and s.cancel_requested_at is null
  returning true into v_ok;
  return coalesce(v_ok, false);
end;
$$;

-- Faxina: leases vencidos sem tentativas restantes -> failed; cancelados em execução -> cancelled.
create function public.sweep_stale_scans() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with upd as (
    update public.scans s
       set status        = case when s.cancel_requested_at is not null
                                then 'cancelled'::public.scan_status
                                else 'failed'::public.scan_status end,
           error_code    = case when s.cancel_requested_at is not null then null else 'worker_lost' end,
           error_message = case when s.cancel_requested_at is not null then null
                                else 'The test runner stopped unexpectedly. This is not a problem in your app.' end,
           finished_at   = now(),
           locked_by     = null
     where s.status in ('validating','running','analyzing')
       and s.lease_expires_at < now()
       and (s.attempts >= 3 or s.cancel_requested_at is not null)
    returning 1)
  select count(*) into v_count from upd;
  return v_count;
end;
$$;

-- Permissões das funções
revoke all on function public.request_scan(uuid)                    from public, anon;
revoke all on function public.cancel_scan(uuid)                     from public, anon;
revoke all on function public.claim_next_scan(text, int)            from public, anon, authenticated;
revoke all on function public.extend_scan_lease(uuid, text, int)    from public, anon, authenticated;
revoke all on function public.sweep_stale_scans()                   from public, anon, authenticated;
revoke all on function public.handle_new_user()                     from public, anon, authenticated;
grant execute on function public.request_scan(uuid)                 to authenticated;
grant execute on function public.cancel_scan(uuid)                  to authenticated;
grant execute on function public.claim_next_scan(text, int)         to service_role;
grant execute on function public.extend_scan_lease(uuid, text, int) to service_role;
grant execute on function public.sweep_stale_scans()                to service_role;
