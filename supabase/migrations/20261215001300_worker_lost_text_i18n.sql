-- Plano i18n: texto novo de `worker_lost`. O de antes ("Dino lost the worker that was running this test.")
-- soava a infraestrutura; o novo diz o que aconteceu com o teste. O texto fica em inglês no banco (operação e
-- suporte); a web mostra a tradução pelo código.
-- Fonte única: SCAN_ERROR_MESSAGES.worker_lost em packages/shared/src/scan-errors.ts, no mesmo commit desta migration.
-- Só o texto muda: mesma assinatura (`create or replace` mantém dono e grants) e a mesma lógica da migration 1100.
create or replace function public.sweep_stale_scans() returns integer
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
                                else 'Dino''s test stopped unexpectedly before it could finish.' end,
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
