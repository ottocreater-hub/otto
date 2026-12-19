-- Plano 7.16: um único texto para `worker_lost`. O texto oficial é o de apps/worker/src/orchestrator/codes.ts
-- (SCAN_ERROR_MESSAGES.worker_lost), aprovado na W4; `sweep_stale_scans` gravava um texto próprio e diferente.
-- Só o texto muda: mesma assinatura, `create or replace` mantém dono e grants (execute só service_role),
-- e a lógica (status, error_code, tentativas, cancelamento) é idêntica à da 0300.
--
-- Se o texto de worker_lost mudar no mapa compartilhado (@dino/shared), uma migration nova deve acompanhar,
-- e o teste supabase/tests/sweep_worker_lost_text.test.sql deve ser atualizado junto.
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
                                else 'Dino lost the worker that was running this test.' end,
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
