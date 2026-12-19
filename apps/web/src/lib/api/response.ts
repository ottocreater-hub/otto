import type { ApiErrorBody, ApiErrorCode, TargetRefusalReason } from "@dino/shared";

/** Status HTTP de cada código estável. */
const STATUS: Record<ApiErrorCode, number> = {
  unauthenticated: 401,
  invalid_request: 400,
  authorization_required: 422,
  invalid_url: 422,
  target_blocked: 422,
  scan_already_active: 409,
  daily_scan_limit: 429,
  scan_not_cancellable: 409,
  not_found: 404,
  rate_limited: 429,
  method_not_allowed: 405,
  internal_error: 500,
};

/** Toda resposta da API é privada: depende da sessão e pode conter URLs assinadas. */
const BASE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(body, { status, headers: { ...BASE_HEADERS, ...headers } });
}

export type ApiErrorExtra = {
  reason?: TargetRefusalReason;
  fields?: string[];
  retryAfterSeconds?: number;
  /** Só em `method_not_allowed`: valor do cabeçalho `Allow`. */
  allow?: string;
};

/** Erro com código estável. Nunca recebe texto do Postgres, do Supabase nem IPs resolvidos. */
export function apiError(code: ApiErrorCode, extra: ApiErrorExtra = {}): Response {
  const error: ApiErrorBody["error"] = { code };
  if (extra.reason) error.reason = extra.reason;
  if (extra.fields) error.fields = extra.fields;
  if (extra.retryAfterSeconds !== undefined) error.retry_after_seconds = extra.retryAfterSeconds;

  const headers: Record<string, string> = {};
  if (extra.retryAfterSeconds !== undefined)
    headers["Retry-After"] = String(extra.retryAfterSeconds);
  if (extra.allow) headers["Allow"] = extra.allow;
  return jsonResponse({ error } satisfies ApiErrorBody, STATUS[code], headers);
}

/**
 * Handlers 405 para os métodos que a rota NÃO aceita. Sem eles o Next responde 405 sem corpo e sem
 * `Cache-Control`. Uso: `export const { GET, PUT, PATCH, DELETE } = methodNotAllowed("POST");`
 */
export function methodNotAllowed<A extends string>(allow: A) {
  const handler = () => apiError("method_not_allowed", { allow });
  return { GET: handler, POST: handler, PUT: handler, PATCH: handler, DELETE: handler };
}

/** Tamanho máximo do corpo JSON das rotas de escrita (o maior campo útil tem 2048 caracteres). */
export const MAX_BODY_BYTES = 16 * 1024;

export type BodyResult = { ok: true; value: unknown } | { ok: false };

/**
 * Lê o corpo como JSON com teto de BYTES, em stream: para de ler e cancela a conexão assim que passa
 * de `MAX_BODY_BYTES`, mesmo sem `content-length` (envio em partes). Nunca lança.
 */
export async function readJsonBody(request: Request): Promise<BodyResult> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { ok: false };
  if (!request.body) return { ok: false };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { ok: false };
  }
}
