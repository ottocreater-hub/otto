/**
 * Códigos estáveis de falha de scan e o texto de cada um (plano 5.4 e regra da Helena sobre `error_message`).
 * É a ÚNICA fonte desses textos: o orchestrator grava `scans.error_message` a partir daqui e a web mostra
 * o texto a partir de `scans.error_code`. Nunca a mensagem crua de uma exceção, nunca URL, query ou credencial.
 * Seguro para o browser (sem módulos de Node).
 */

export const SCAN_ERROR_CODES = [
  "target_blocked",
  "invalid_target",
  "timeout",
  "worker_lost",
  "internal_error",
] as const;

export type ScanErrorCode = (typeof SCAN_ERROR_CODES)[number];

export const SCAN_ERROR_MESSAGES: Readonly<Record<ScanErrorCode, string>> = {
  target_blocked: "The address you entered points somewhere Dino isn't allowed to test.",
  invalid_target: "The address you entered isn't a web address Dino can test.",
  timeout: "Dino ran out of time before the test could finish.",
  worker_lost: "Dino's test stopped unexpectedly before it could finish.",
  internal_error: "Something went wrong on Dino's side while running this test.",
};

export function isScanErrorCode(code: unknown): code is ScanErrorCode {
  return typeof code === "string" && (SCAN_ERROR_CODES as readonly string[]).includes(code);
}

/** Texto de um `error_code`. Código ausente ou desconhecido cai em `internal_error`. */
export function scanErrorMessage(code: string | null | undefined): string {
  return isScanErrorCode(code) ? SCAN_ERROR_MESSAGES[code] : SCAN_ERROR_MESSAGES.internal_error;
}

/**
 * Por que a navegação não conseguiu um veredito sobre o app (`evidence.inconclusive_reason`). Tudo aqui é
 * "Dino não conseguiu testar", nunca "o app falhou". O worker grava o código; a web traduz pelo código
 * (`report.inconclusive.<code>`), nunca pelo texto de `test_cases.observed`.
 */
export const INCONCLUSIVE_REASONS = [
  "dns_not_found",
  "connection_refused",
  "connection_reset",
  "connection_timeout",
  "tls_error",
  "navigation_timeout",
  "too_many_redirects",
  "empty_response",
  "blocked_by_policy",
  "tunnel_failed",
  "denial_log_incomplete",
  "page_crashed",
  "request_limit",
  "navigation_failed",
] as const;

export type InconclusiveReason = (typeof INCONCLUSIVE_REASONS)[number];

export function isInconclusiveReason(code: unknown): code is InconclusiveReason {
  return typeof code === "string" && (INCONCLUSIVE_REASONS as readonly string[]).includes(code);
}
