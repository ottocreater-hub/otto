-- B1.4 (plano 7.10): registro de uso de scans que NÃO depende de `scans`.
--
-- Brecha: o usuário tem DELETE em `projects` e o delete cascateia para `scans`. Contar os limites
-- (10/24 h e teto de 30/24 h) em `scans` fazia "apagar o projeto" zerar os dois. A contagem passa a
-- vir de `scan_usage`, sem FK para `scans`: apagar projeto ou scan não apaga o uso.
-- Só some com o usuário (on delete cascade de auth.users) ou pela retenção (linhas > 48 h).
create table public.scan_usage (
  scan_id    uuid primary key,  -- sem FK para scans, de propósito
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  dino_fault boolean not null default false  -- falhou por culpa do Dino: não conta no limite de 10
);
create index scan_usage_user_created_idx on public.scan_usage (user_id, created_at);

-- RLS ligado, sem policy e sem grant: nem anon, nem authenticated, nem service_role mexem aqui.
-- Só as funções security definer abaixo (e o request_scan).
alter table public.scan_usage enable row level security;
revoke all on public.scan_usage from public, anon, authenticated, service_role;

-- Backfill: scans que já existem entram no registro.
insert into public.scan_usage (scan_id, user_id, created_at, dino_fault)
select s.id, s.user_id, s.created_at,
       (s.status = 'failed' and coalesce(s.error_code, '') in ('internal_error','timeout','worker_lost'))
from public.scans s
on conflict (scan_id) do nothing;

-- Mantém o registro em sincronia, na MESMA transação de quem mexe em scans:
--   insert  -> cria a linha de uso (qualquer caminho: request_scan, service role, SQL);
--   update  -> marca dino_fault quando o scan fica failed por internal_error/timeout/worker_lost
--              (cobre o worker e a faxina de lease sem mudar o worker). Nunca desmarca.
create function public.track_scan_usage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_fault boolean := new.status = 'failed'
                     and coalesce(new.error_code, '') in ('internal_error','timeout','worker_lost');
begin
  if tg_op = 'INSERT' then
    insert into public.scan_usage (scan_id, user_id, created_at, dino_fault)
    values (new.id, new.user_id, new.created_at, v_fault)
    on conflict (scan_id) do nothing;
  elsif v_fault then
    update public.scan_usage set dino_fault = true where scan_id = new.id and not dino_fault;
  end if;
  return null;
end;
$$;
revoke all on function public.track_scan_usage() from public, anon, authenticated, service_role;

create trigger scans_track_usage_insert after insert on public.scans
  for each row execute function public.track_scan_usage();
create trigger scans_track_usage_update after update of status, error_code on public.scans
  for each row execute function public.track_scan_usage();

-- request_scan conta pelo registro. O resto é igual ao da migration 0700
-- (security definer, search_path vazio, daily_scan_limit antes de scan_already_active).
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
         count(*) filter (where not u.dino_fault)
    into v_total, v_counted
  from public.scan_usage u
  where u.user_id = v_uid and u.created_at > now() - interval '24 hours';

  if v_total >= 30 or v_counted >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')))
    returning id into v_id;  -- o trigger grava a linha em scan_usage na mesma transação
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;
