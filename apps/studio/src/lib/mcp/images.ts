import { IMAGE_LIMITS, IMAGE_MIME_TYPES, type ImageMimeType } from "@otto/shared";
import { stripImageMetadata } from "@otto/shared/image-metadata";
import { callRpc, run, UUID, type McpDeps } from "./handlers";
import { mcpError, mcpJson } from "./response";

/**
 * Anexar uma imagem a um cartão pelo MCP (POST /api/mcp/cards/{id}/images). Caminho A do plano (§10): sem service role.
 * Antes de reservar, o arquivo perde local, dados da câmera, autor e comentários; é a versão limpa que é guardada.
 *   1. `mcp_reserve_card_image` (token → o banco valida cartão, tipo, tamanho, 10 por cartão, 60 por hora e gera o
 *      caminho do Storage);
 *   2. este servidor sobe os bytes com a chave publishable (papel `anon`), cru e com `x-upsert: false`; a política do
 *      Storage só aceita o caminho reservado, com o tipo e o tamanho reservados;
 *   3. `mcp_confirm_card_image` confere o arquivo real e marca a reserva como usada.
 * Nunca loga nem devolve nome de arquivo, caminho, id da reserva ou URL.
 */
export interface McpImageDeps extends McpDeps {
  /** Sobe os bytes em `card-images/<path>`. `true` só quando o Storage aceitou. */
  upload(path: string, bytes: Uint8Array, mime: ImageMimeType): Promise<boolean>;
}

const MIME = new Set<string>(IMAGE_MIME_TYPES);

/** Confere os primeiros bytes do arquivo contra o tipo declarado (JPEG, PNG, GIF, WEBP). */
export function matchesImageSignature(bytes: Uint8Array, mime: ImageMimeType): boolean {
  const at = (i: number, ...sig: number[]) => sig.every((b, k) => bytes[i + k] === b);
  switch (mime) {
    case "image/jpeg":
      return bytes.length >= 3 && at(0, 0xff, 0xd8, 0xff);
    case "image/png":
      return bytes.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/gif":
      // GIF87a ou GIF89a
      return (
        bytes.length >= 6 &&
        at(0, 0x47, 0x49, 0x46, 0x38) &&
        (bytes[4] === 0x37 || bytes[4] === 0x39) &&
        bytes[5] === 0x61
      );
    case "image/webp":
      // RIFF....WEBP
      return bytes.length >= 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
  }
}

/** Controles, espaços invisíveis e marcas de direção (usadas para enganar o olho num nome de arquivo). */
function isInvisible(c: number): boolean {
  return (
    c <= 0x1f ||
    (c >= 0x7f && c <= 0x9f) ||
    (c >= 0x200b && c <= 0x200f) ||
    (c >= 0x2028 && c <= 0x202e) ||
    (c >= 0x2066 && c <= 0x2069) ||
    c === 0xfeff
  );
}

/**
 * Nome do arquivo vindo do cabeçalho (texto não confiável): decodifica o percent-encoding (se vier malformado, usa
 * "image"), tira pasta (`/` e `\`), controles e marcas de direção, e corta em 120. `null` se nada sobrar.
 */
export function cleanFileName(raw: string | null): string | null {
  if (raw === null) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return "image";
  }
  const last = decoded.split(/[\\/]/).pop() ?? "";
  const clean = Array.from(last)
    .filter((ch) => !isInvisible(ch.codePointAt(0) ?? 0))
    .join("")
    .trim();
  return Array.from(clean).slice(0, IMAGE_LIMITS.nameMax).join("").trim() || null;
}

/** Lê o corpo até `declared` bytes (no máximo). `null` se o corpo não tem exatamente `declared` bytes. */
async function readExact(request: Request, declared: number): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const out = new Uint8Array(declared);
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (received + value.byteLength > declared) {
        await reader.cancel().catch(() => {});
        return null;
      }
      out.set(value, received);
      received += value.byteLength;
    }
  } catch {
    return null;
  }
  return received === declared ? out : null;
}

export function handleAddCardImage(
  request: Request,
  deps: McpImageDeps,
  id: string,
): Promise<Response> {
  return run("POST /api/mcp/cards/{id}/images", request, async (token) => {
    if (!UUID.test(id)) return { response: mcpError("card_not_found") };

    const mime = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!MIME.has(mime)) return { response: mcpError("unsupported_type") };

    // Tamanho declarado: recusa antes de ler um byte do corpo.
    const rawLength = request.headers.get("content-length");
    if (rawLength === null || !/^\d{1,12}$/.test(rawLength))
      return { response: mcpError("length_required") };
    const declared = Number(rawLength);
    if (declared > IMAGE_LIMITS.maxBytes) return { response: mcpError("too_large") };
    if (declared < 1) return { response: mcpError("invalid_image") };

    const bytes = await readExact(request, declared);
    if (!bytes) return { response: mcpError("invalid_image") };
    if (!matchesImageSignature(bytes, mime as ImageMimeType))
      return { response: mcpError("invalid_image") };
    // Antes da reserva: o tamanho reservado tem de ser o do arquivo limpo. Se não der para limpar, não guarda.
    const clean = stripImageMetadata(bytes);
    if (!clean) return { response: mcpError("invalid_image") };

    const reserved = await callRpc(
      deps,
      "mcp_reserve_card_image",
      {
        p_token: token,
        p_card_id: id,
        p_mime: mime,
        p_size: clean.bytes.byteLength,
        p_name: cleanFileName(request.headers.get("x-otto-file-name")),
      },
      "none",
    );
    if ("response" in reserved) return reserved;
    const r = reserved.data as { id?: unknown; path?: unknown } | null;
    if (typeof r?.id !== "string" || typeof r.path !== "string")
      return { response: mcpError("unavailable") };

    if (!(await deps.upload(r.path, clean.bytes, clean.mime)))
      return { response: mcpError("unavailable") };

    const confirmed = await callRpc(
      deps,
      "mcp_confirm_card_image",
      { p_token: token, p_id: r.id },
      "none",
    );
    if ("response" in confirmed) return confirmed;
    const c = confirmed.data as Record<string, unknown> | null;
    if (!c || typeof c.name !== "string") return { response: mcpError("unavailable") };
    return {
      response: mcpJson({
        image: {
          name: c.name,
          mime_type: String(c.mime_type ?? mime),
          size_bytes: Number(c.size_bytes ?? clean.bytes.byteLength),
          is_cover: c.is_cover === true,
        },
      }),
    };
  });
}
