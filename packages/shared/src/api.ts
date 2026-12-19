/**
 * Contrato da API web (`/api/*`): códigos de erro estáveis e formas das respostas.
 * Seguro para o browser. A UI mostra o texto a partir do `code` (e do `reason`), nunca de texto do servidor.
 */
import type { ResolveAndCheckFailureReason } from "./server/dns-check";
import type { TargetUrlErrorReason } from "./url-policy";

export const API_ERROR_CODES = [
  "unauthenticated",
  "invalid_request",
  "authorization_required",
  "invalid_url",
  "target_blocked",
  "scan_already_active",
  "daily_scan_limit",
  "scan_not_cancellable",
  "not_found",
  "rate_limited",
  "method_not_allowed",
  "internal_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Motivos de recusa da URL do alvo: enum de `parseTargetUrl` + enum de `resolveAndCheck`. Sem texto livre. */
export type TargetRefusalReason = TargetUrlErrorReason | ResolveAndCheckFailureReason;

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    /** Só em `invalid_url` e `target_blocked`. */
    reason?: TargetRefusalReason;
    /** Só em `invalid_request`: nomes dos campos inválidos (sem mensagens). */
    fields?: string[];
    /** Só em `rate_limited`. */
    retry_after_seconds?: number;
  };
};
