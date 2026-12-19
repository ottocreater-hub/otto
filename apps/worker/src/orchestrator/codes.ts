/**
 * Motivos de "inconclusivo" e rótulos de rede do orchestrator. Os códigos e textos de falha de scan
 * (`scans.error_code` e `error_message`) vivem em `@dino/shared` (`scan-errors.ts`), fonte única com a web.
 * `test_cases.observed` é montado SÓ a partir de INCONCLUSIVE_OBSERVED: nunca a mensagem crua de uma exceção,
 * nunca URL, query ou credencial.
 */

import type { InconclusiveReason } from "@dino/shared";

export type { InconclusiveReason };

export const INCONCLUSIVE_OBSERVED: Readonly<Record<InconclusiveReason, string>> = {
  dns_not_found: "Dino couldn't find this site's address (the DNS lookup failed).",
  connection_refused: "The server refused the connection.",
  connection_reset: "The connection was closed before the page finished loading.",
  connection_timeout: "The server didn't answer in time.",
  tls_error: "The secure (HTTPS) connection couldn't be set up. The certificate may be invalid.",
  navigation_timeout: "The page took too long to load, so Dino stopped waiting.",
  too_many_redirects: "The page redirected too many times.",
  empty_response: "The server closed the connection without sending a response.",
  blocked_by_policy:
    "The page sent Dino to an address it isn't allowed to visit (like a private network), so Dino stopped for safety.",
  tunnel_failed: "Dino's safe connection to the site couldn't be opened.",
  denial_log_incomplete:
    "Dino's safe connection to the site was refused, but its record of refusals was incomplete, so the reason couldn't be confirmed.",
  page_crashed: "The page crashed while loading.",
  request_limit: "The page made more requests than Dino allows in one test.",
  navigation_failed: "The page couldn't be loaded.",
};

/** Códigos curtos do Chromium (`net::ERR_*`) → motivo. Qualquer outro vira `navigation_failed`. */
const NET_ERROR_REASONS: Readonly<Record<string, InconclusiveReason>> = {
  ERR_NAME_NOT_RESOLVED: "dns_not_found",
  ERR_NAME_RESOLUTION_FAILED: "dns_not_found",
  ERR_CONNECTION_REFUSED: "connection_refused",
  ERR_CONNECTION_RESET: "connection_reset",
  ERR_CONNECTION_CLOSED: "connection_reset",
  ERR_CONNECTION_ABORTED: "connection_reset",
  ERR_CONNECTION_TIMED_OUT: "connection_timeout",
  ERR_TIMED_OUT: "connection_timeout",
  ERR_ADDRESS_UNREACHABLE: "connection_timeout",
  ERR_TOO_MANY_REDIRECTS: "too_many_redirects",
  ERR_EMPTY_RESPONSE: "empty_response",
  ERR_TUNNEL_CONNECTION_FAILED: "tunnel_failed",
  ERR_PROXY_CONNECTION_FAILED: "tunnel_failed",
};

/**
 * Extrai só o código `net::ERR_*` de uma mensagem de erro do Playwright. A mensagem em si nunca é guardada.
 * Devolve `null` se não houver código.
 */
export function netErrorCode(message: string): string | null {
  const match = /net::(ERR_[A-Z0-9_]{1,64})/.exec(message);
  return match?.[1] ?? null;
}

export function reasonFromNetError(code: string | null): InconclusiveReason {
  if (code === null) return "navigation_failed";
  const direct = NET_ERROR_REASONS[code];
  if (direct) return direct;
  if (
    code.startsWith("ERR_CERT_") ||
    code.startsWith("ERR_SSL_") ||
    code === "ERR_BAD_SSL_CLIENT_AUTH_CERT"
  ) {
    return "tls_error";
  }
  return "navigation_failed";
}

/** Texto de falha curto e estável para `failed_requests[].failure` (sem a mensagem crua). */
export function failureLabel(rawFailure: string | null | undefined): string {
  const code = typeof rawFailure === "string" ? netErrorCode(rawFailure) : null;
  return code ?? "request_failed";
}
