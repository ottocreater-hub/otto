import type { McpErrorBody, McpErrorCode } from "@otto/shared";
import { MCP_MAX_BODY_BYTES } from "@otto/shared";

/** Status HTTP de cada código estável da API do conector. */
const STATUS: Record<McpErrorCode, number> = {
  invalid_token: 401,
  invalid_card: 400,
  invalid_filter: 400,
  invalid_json: 400,
  payload_too_large: 413,
  card_not_found: 404,
  rate_limited: 429,
  card_limit_reached: 429,
  method_not_allowed: 405,
  unavailable: 503,
  invalid_image: 400,
  unsupported_type: 400,
  too_large: 413,
  image_limit_reached: 409,
  storage_quota_reached: 409,
  length_required: 411,
};

/** Texto para o Claude (e para quem lê o log do conector). Nunca mensagem do banco, nunca o token. */
const MESSAGE: Record<McpErrorCode, string> = {
  invalid_token:
    "The Otto token is missing, malformed, unknown or revoked. Create a new one in Otto (Connect page) and update the connector.",
  invalid_card: "The card data is not valid.",
  invalid_filter: "A filter is not valid.",
  invalid_json: "The request body is not valid JSON.",
  payload_too_large: "The request body is too large.",
  card_not_found: "No card with that id exists in this account.",
  rate_limited:
    "Too many cards or images were sent through the connector in the last hour. Try again later.",
  card_limit_reached: "This account reached its limit of cards. Delete some cards in Otto first.",
  method_not_allowed: "Method not allowed.",
  unavailable: "Otto is temporarily unavailable. Try again in a moment.",
  invalid_image: "The file is not a valid jpg, png, webp or gif image.",
  unsupported_type: "Only jpg, png, webp and gif images are accepted.",
  too_large: "The image is larger than 10 MB.",
  image_limit_reached: "This card already has 10 images. Remove one in Otto first.",
  storage_quota_reached:
    "The account's 500 MB of image space is full. Delete some images in Otto first.",
  length_required: "The request needs a Content-Length header.",
};

/** Sem CORS (nenhum `Access-Control-*`): o cliente é um processo Node, não um navegador. */
const BASE_HEADERS = { "Cache-Control": "no-store" } as const;

export function mcpJson(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return Response.json(body, { status, headers: { ...BASE_HEADERS, ...headers } });
}

export function mcpError(
  code: McpErrorCode,
  field?: string,
  extra?: Record<string, string>,
): Response {
  const error: McpErrorBody["error"] = { code, message: MESSAGE[code] };
  if (field) error.field = field;
  const headers: Record<string, string> = { ...extra };
  if (code === "invalid_token") headers["WWW-Authenticate"] = "Bearer";
  return mcpJson({ error } satisfies McpErrorBody, STATUS[code], headers);
}

/** 405 com `Allow` para os métodos que a rota não aceita. */
export function mcpMethodNotAllowed<A extends string>(allow: A) {
  const handler = () => mcpError("method_not_allowed", undefined, { Allow: allow });
  return {
    GET: handler,
    POST: handler,
    PUT: handler,
    PATCH: handler,
    DELETE: handler,
    HEAD: handler,
    OPTIONS: handler,
  };
}

export type BodyResult =
  { ok: true; value: unknown } | { ok: false; code: "invalid_json" | "payload_too_large" };

/**
 * Lê o corpo JSON com teto de BYTES (`MCP_MAX_BODY_BYTES`), em stream: cancela a leitura ao passar do teto, mesmo
 * sem `content-length`. Nunca lança.
 */
export async function readMcpBody(request: Request): Promise<BodyResult> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MCP_MAX_BODY_BYTES)
    return { ok: false, code: "payload_too_large" };
  if (!request.body) return { ok: false, code: "invalid_json" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MCP_MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false, code: "payload_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, code: "invalid_json" };
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return {
      ok: true,
      value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown,
    };
  } catch {
    return { ok: false, code: "invalid_json" };
  }
}
