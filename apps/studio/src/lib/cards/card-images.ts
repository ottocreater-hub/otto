/**
 * Imagens dos cartões: tipos, limites e regras puras (sem rede, sem React).
 * v0: sem tabela; a lista vem do próprio Storage (`{user_id}/{card_id}/{arquivo}`). O bucket também impõe 10 MB e os tipos.
 * O nome do arquivo é sempre texto: nunca vai para URL, atributo de link ou log.
 */

import {
  IMAGE_EXTENSIONS,
  IMAGE_LIMITS,
  IMAGE_MIME_TYPES,
  type ImageMimeType,
} from "@otto/shared/creators";

export {
  IMAGE_BUCKET,
  IMAGE_MIME_TYPES,
  IMAGE_URL_TTL_S,
  type ImageMimeType,
} from "@otto/shared/creators";

export const IMAGE_MAX_BYTES = IMAGE_LIMITS.maxBytes;
export const IMAGE_MAX_PER_CARD = IMAGE_LIMITS.perCard;
/** Espaço total por pessoa, como aparece no texto `errQuota`. */
export const IMAGE_QUOTA_LABEL = `${IMAGE_LIMITS.userQuotaBytes / 1024 / 1024} MB`;
/** `accept` do seletor de arquivos. Sem HEIC: a galeria do iPhone converte para JPEG sozinha. */
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",");

/** Imagem do cartão. `id` é "cartão/arquivo" (caminho sem o dono): serve de chave e nunca vai para a tela. */
export type CardImage = {
  id: string;
  card_id: string;
  mime_type: string;
  size_bytes: number;
  /** A capa é a primeira imagem por ordem de nome (que começa pela data de envio). */
  is_cover: boolean;
  position: number;
  created_at: string;
};

/** Chaves de erro (textos em `studio.images.*`). */
export type ImageErrorKey =
  "errType" | "errSize" | "errInvalid" | "errCount" | "errFull" | "errQuota" | "errNetwork";

export type ImageIssue = {
  id: string;
  key: ImageErrorKey;
  /** Nome do arquivo (já encurtado) quando a mensagem usa `{name}`. */
  name?: string;
  /** Quantas imagens ainda cabem, para `errCount`. */
  count?: number;
};

export function isAcceptedMime(type: string): boolean {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(type);
}

/** Corta no meio um nome com mais de 40 caracteres (`inicio…fim.png`). Só para mostrar. */
export function truncateName(name: string, max = 40): string {
  const chars = Array.from(name);
  if (chars.length <= max) return name;
  const keep = max - 1;
  const tail = Math.ceil(keep / 2);
  const head = keep - tail;
  return `${chars.slice(0, head).join("")}…${chars.slice(chars.length - tail).join("")}`;
}

let issueSeq = 0;
function issue(key: ImageErrorKey, extra: Omit<ImageIssue, "id" | "key"> = {}): ImageIssue {
  issueSeq += 1;
  return { id: `issue-${issueSeq}`, key, ...extra };
}

export type FileLike = { name: string; type: string; size: number };

/**
 * Confere o que a pessoa escolheu antes de enviar: tipo, tamanho e quantos ainda cabem no cartão.
 * Devolve os arquivos que entram (na ordem escolhida) e um aviso por arquivo que ficou de fora.
 * É só cortesia: o servidor valida de novo pelo conteúdo real.
 */
export function validateSelection<T extends FileLike>(
  files: readonly T[],
  existingCount: number,
): { accepted: T[]; issues: ImageIssue[] } {
  const issues: ImageIssue[] = [];
  const room = Math.max(0, IMAGE_MAX_PER_CARD - existingCount);
  if (files.length > 0 && room === 0) {
    return { accepted: [], issues: [issue("errFull")] };
  }
  const accepted: T[] = [];
  let overflow = 0;
  for (const file of files) {
    if (!isAcceptedMime(file.type)) {
      issues.push(issue("errType", { name: truncateName(file.name) }));
    } else if (file.size > IMAGE_MAX_BYTES) {
      issues.push(issue("errSize", { name: truncateName(file.name) }));
    } else if (accepted.length >= room) {
      overflow += 1;
    } else {
      accepted.push(file);
    }
  }
  if (overflow > 0) issues.push(issue("errCount", { count: room }));
  return { accepted, issues };
}

/** Falha de envio, já traduzida: o que mostrar e se faz sentido "Tentar de novo". */
export type UploadFailure = { key: ImageErrorKey; retryable: boolean };

/** Traduz o erro do Storage em erro de tela. Nada de texto do servidor vai à tela. */
export function failureFromStorage(
  statusCode: string | number | undefined,
  message: string,
): UploadFailure {
  // Recusas do banco (20261227000010): tentar de novo não adianta.
  if (message === "image_limit_reached") return { key: "errFull", retryable: false };
  if (message === "storage_quota_reached") return { key: "errQuota", retryable: false };
  const status = Number(statusCode);
  if (status === 413 || /exceeded|too large|maximum/i.test(message)) {
    return { key: "errSize", retryable: false };
  }
  if (status === 415 || /mime|not supported|invalid type/i.test(message)) {
    return { key: "errType", retryable: false };
  }
  return { key: "errNetwork", retryable: true };
}

/** Ordem da grade: da mais antiga para a mais nova (`position`, depois criação). */
export function sortImages<T extends Pick<CardImage, "position" | "created_at">>(
  images: readonly T[],
): T[] {
  return [...images].sort((a, b) =>
    a.position !== b.position
      ? a.position - b.position
      : a.created_at < b.created_at
        ? -1
        : a.created_at > b.created_at
          ? 1
          : 0,
  );
}

export function coverOf<T extends Pick<CardImage, "is_cover">>(images: readonly T[]): T | null {
  return images.find((i) => i.is_cover) ?? null;
}

export function extensionOf(mime: string): string {
  return IMAGE_EXTENSIONS[mime as ImageMimeType] ?? "bin";
}
