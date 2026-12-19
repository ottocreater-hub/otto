-- B1.3 (plano 7.9-1): limite diário que não conta falha por culpa do Dino + teto de abuso.
--
-- Limite diário (10 por 24 h): não conta scans `failed` com error_code em
-- ('internal_error','timeout','worker_lost'). Continuam contando completed, cancelled e failed com
-- 'target_blocked' ou 'invalid_target' (o alvo é do usuário). Falha sem error_code também conta (conservador).
-- Teto de abuso (30 por 24 h): conta TUDO. Uma página hostil pode provocar timeout de propósito;
-- sem este teto ela daria scans infinitos. Mesmo erro `daily_scan_limit`.
--
-- `error_code` só é gravado pelo worker (service role): `authenticated` não tem UPDATE em scans,
-- então o usuário não consegue forjar a isenção (provado em pgTAP).
-- `create or replace` mantém os grants e o dono; o resto da função é igual ao da migration 0300.
create or replace function public.request_scan(p_project_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_url     text;
  v_id      uuid;
  v_counted integer;
  v_total   integer;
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

  select count(*),
         count(*) filter (where not (s.status = 'failed'
                                     and coalesce(s.error_code, '') in ('internal_error','timeout','worker_lost')))
    into v_total, v_counted
  from public.scans s
  where s.user_id = v_uid and s.created_at > now() - interval '24 hours';

  if v_total >= 30 or v_counted >= 10 then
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
