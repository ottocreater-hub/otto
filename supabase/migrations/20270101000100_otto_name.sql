-- O produto se chama Otto: troca o que ainda usava o nome antigo no banco.
-- As migrations anteriores não mudam (histórico já aplicado); esta passa por cima delas.
--   1) O token pessoal do conector nasce com `otto_` e só esse formato é aceito.
--   2) Os tokens do formato antigo ficam revogados: a tela mostra a verdade e a pessoa cria outro.
--   3) `scan_usage.dino_fault` vira `otto_fault`, com as funções que a usam.
-- `create or replace` mantém dono e permissões de cada função.

alter table public.scan_usage rename column dino_fault to otto_fault;

CREATE OR REPLACE FUNCTION public.create_api_token(p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid   uuid := auth.uid();
  v_name  text := btrim(p_name);
  v_token text;
  v_id    uuid;
  v_at    timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('api_tokens:' || v_uid::text, 0));
  -- Depois do lock: se a senha acabou de ser trocada em outra sessão, esta já não existe mais.
  perform public.require_live_session();
  if (select count(*) from public.api_tokens where user_id = v_uid and revoked_at is null) >= 10 then
    raise exception 'token_limit_reached' using errcode = 'P0001';
  end if;

  v_token := 'otto_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.api_tokens (user_id, name, token_hash, prefix)
  values (v_uid, v_name, sha256(convert_to(v_token, 'UTF8')), left(v_token, 13))
  returning id, created_at into v_id, v_at;

  return jsonb_build_object('id', v_id, 'name', v_name, 'prefix', left(v_token, 13),
                            'created_at', v_at, 'token', v_token);
end;
$function$;

CREATE OR REPLACE FUNCTION public.mcp_auth(p_token text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id  uuid;
  v_uid uuid;
begin
  if p_token is null or p_token !~ '^otto_[0-9a-f]{64}$' then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  select t.id, t.user_id into v_id, v_uid
    from public.api_tokens t
   where t.token_hash = sha256(convert_to(p_token, 'UTF8')) and t.revoked_at is null;
  if v_uid is null then
    raise exception 'invalid_token' using errcode = '28000';
  end if;
  update public.api_tokens set last_used_at = now()
   where id = v_id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  return v_uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_scan(p_project_id uuid, p_locale text DEFAULT 'en'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := auth.uid();
  v_locale  text := coalesce(p_locale, 'en');
  v_url     text;
  v_id      uuid;
  v_counted integer;
  v_total   integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.require_live_session();

  if v_locale not in ('en','es','pt-BR') then
    raise exception 'invalid_locale' using errcode = '22023';
  end if;

  select p.base_url into v_url
  from public.projects p
  where p.id = p_project_id and p.user_id = v_uid;
  if v_url is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;

  select count(*),
         count(*) filter (where not u.otto_fault)
    into v_total, v_counted
  from public.scan_usage u
  where u.user_id = v_uid and u.created_at > now() - interval '24 hours';

  if v_total >= 30 or v_counted >= 10 then
    raise exception 'daily_scan_limit' using errcode = 'P0001';
  end if;

  begin
    insert into public.scans (project_id, user_id, target_url, config, locale)
    values (p_project_id, v_uid, v_url,
            jsonb_build_object('profile','default','viewports', jsonb_build_array('desktop')), v_locale)
    returning id into v_id;  -- o trigger grava a linha em scan_usage na mesma transação
  exception when unique_violation then
    raise exception 'scan_already_active' using errcode = 'P0001';
  end;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.sweep_stale_scans()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_count integer;
begin
  with upd as (
    update public.scans s
       set status        = case when s.cancel_requested_at is not null
                                then 'cancelled'::public.scan_status
                                else 'failed'::public.scan_status end,
           error_code    = case when s.cancel_requested_at is not null then null else 'worker_lost' end,
           error_message = case when s.cancel_requested_at is not null then null
                                else 'Otto''s test stopped unexpectedly before it could finish.' end,
           finished_at   = now(),
           locked_by     = null
     where s.status in ('validating','running','analyzing')
       and s.lease_expires_at < now()
       and (s.attempts >= 3 or s.cancel_requested_at is not null)
    returning 1)
  select count(*) into v_count from upd;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.track_scan_usage()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fault boolean := new.status = 'failed'
                     and coalesce(new.error_code, '') in ('internal_error','timeout','worker_lost');
begin
  if tg_op = 'INSERT' then
    insert into public.scan_usage (scan_id, user_id, created_at, otto_fault)
    values (new.id, new.user_id, new.created_at, v_fault)
    on conflict (scan_id) do nothing;
  elsif v_fault then
    update public.scan_usage set otto_fault = true where scan_id = new.id and not otto_fault;
  end if;
  return null;
end;
$function$;

update public.api_tokens set revoked_at = now()
 where revoked_at is null and prefix not like 'otto\_%';
