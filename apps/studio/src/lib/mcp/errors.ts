import type { McpErrorCode } from "@otto/shared";
import { mcpError } from "./response";

/** O que o supabase-js devolve quando o PostgREST responde erro (só o que usamos). */
export interface RpcError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}

/** Onde o `field` do banco começa, para devolver ao Claude um caminho curto (`title`, não `patch.title`). */
export type FieldScope = "cards" | "card" | "patch" | "none";

/** Tira o prefixo interno do `detail` do banco: `cards[0].title` → `title` (POST /cards), `patch.title` → `title`. */
export function fieldFromDetail(
  detail: string | null | undefined,
  scope: FieldScope,
): string | undefined {
  if (!detail || !/^[A-Za-z0-9_.[\]]{1,60}$/.test(detail)) return undefined;
  if (scope === "card") return detail.replace(/^cards\[0\]\.?/, "") || undefined;
  if (scope === "patch") return detail.replace(/^patch\.?/, "") || undefined;
  return detail;
}

/** Erro do banco → código estável. `null` quando o erro não é um dos conhecidos (vira 503). */
export function classifyRpcError(error: RpcError): McpErrorCode | null {
  const message = error.message ?? "";
  switch (error.code) {
    case "28000":
      return "invalid_token";
    case "P0002":
      // upload_missing / upload_not_found: o envio ao Storage não chegou ou a reserva sumiu (falha nossa, não do cartão)
      return message.startsWith("upload_") ? "unavailable" : "card_not_found";
    case "22023":
      if (message === "invalid_image") return "invalid_image";
      return message === "invalid_filter" ? "invalid_filter" : "invalid_card";
    case "22007":
    case "22008":
    // 22P05: texto com \u0000 (o jsonb não aceita NUL). A rota já barra antes; isto é a rede de segurança.
    case "22P05":
      return "invalid_card";
    case "P0001":
      if (message === "rate_limited") return "rate_limited";
      if (message === "card_limit_reached") return "card_limit_reached";
      if (message === "image_limit_reached") return "image_limit_reached";
      if (message === "storage_quota_reached") return "storage_quota_reached";
      return null;
    default:
      return null;
  }
}

/** Resposta HTTP para um erro do RPC. Nunca repassa a mensagem do banco. */
export function rpcErrorResponse(
  error: RpcError,
  scope: FieldScope,
): { response: Response; pgCode?: string } {
  const code = classifyRpcError(error);
  const pgCode = error.code ?? undefined;
  if (!code) return { response: mcpError("unavailable"), pgCode };
  const field =
    code === "invalid_card" || code === "invalid_filter"
      ? fieldFromDetail(error.details, scope)
      : undefined;
  return { response: mcpError(code, field), pgCode };
}
