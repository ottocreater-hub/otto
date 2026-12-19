import type { ApiErrorBody, ApiErrorCode, TargetRefusalReason } from "@dino/shared";

export type ApiFailure = {
  ok: false;
  status: number;
  code: ApiErrorCode | "network_error";
  reason?: TargetRefusalReason;
  retryAfterSeconds?: number;
};
export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

/**
 * Chamada às rotas `/api/*` (docs/api.md). Nunca devolve texto do servidor: só o `code` (e `reason`),
 * e a UI escolhe a mensagem. Falha de rede vira `network_error`.
 */
export async function apiRequest<T>(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal },
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: init?.signal,
    });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    let body: Partial<ApiErrorBody> = {};
    try {
      body = (await res.json()) as Partial<ApiErrorBody>;
    } catch {
      /* corpo não-JSON */
    }
    const retryHeader = Number(res.headers.get("Retry-After"));
    return {
      ok: false,
      status: res.status,
      code: body.error?.code ?? "internal_error",
      reason: body.error?.reason,
      retryAfterSeconds:
        body.error?.retry_after_seconds ??
        (Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : undefined),
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return { ok: false, status: 0, code: "network_error" };
  }
}
