/**
 * Sanitização de URLs, textos e evidências (plano da Semana 1, seção 5.5 e esclarecimentos 7.1-6).
 *
 * Tudo que o worker grava (banco, storage, logs) ou envia à IA passa por aqui.
 * Puro (sem Node), nunca lança exceção, sem regex com backtracking catastrófico.
 *
 * Os limites de COLETA (50 itens, 500 caracteres) ficam no `collect.ts` do W4, não aqui.
 */

export const REDACTED = "[redacted]";
export const INVALID_URL = "[invalid-url]";

/** Tamanho padrão de `redactText`. É uma rede de segurança, não um limite de produto. */
export const DEFAULT_MAX_TEXT_LENGTH = 2000;
/** Teto interno de `redactText`: o chamador pode pedir mais, mas nunca passa disso. */
export const ABSOLUTE_MAX_TEXT_LENGTH = 10_000;
/** `redactUrl` não processa URLs maiores que isto (anti-ReDoS): viram `[invalid-url]`. */
export const MAX_REDACT_URL_LENGTH = 16 * 1024;
/** Segmento de path, chave ou valor de query maior que isto é redigido inteiro, sem regex. */
export const MAX_URL_PART_LENGTH = 256;
/** Profundidade máxima de `redactEvidence` (níveis de objeto/array aninhados). */
export const MAX_EVIDENCE_DEPTH = 8;

/** Chaves cujo VALOR é sempre trocado (plano 7.1-6c). */
const SENSITIVE_KEY = /token|secret|password|passwd|cookie|authorization|session|api[-_]?key/i;

// O lookbehind impede começar a casar no meio de uma corrida de "eyJeyJeyJ…" (custo quadrático).
const JWT = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const KEY_PREFIXES = /\b(?:sk-[A-Za-z0-9_-]{16,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,})/g;
const HEX_RUN = /[0-9a-fA-F]{32,}/g;
const OPAQUE_RUN = /[A-Za-z0-9+/_-]{32,}={0,2}/g;
const COOKIE_LINE = /\b(?:set-)?cookie\s*:[^\n]*/gi;
const URL_IN_TEXT = /\bhttps?:\/\/[^\s"'<>]+/gi;

const REDACTABLE_SCHEMES = new Set(["http:", "https:", "ws:", "wss:"]);

/** Heurística para blobs "opacos" de 32+ caracteres (tokens base64/base64url), sem pegar slugs e caminhos. */
function looksLikeOpaqueToken(run: string): boolean {
  const body = run.replace(/=+$/, "");
  const hasDigit = /\d/.test(body);
  const hasLetter = /[A-Za-z]/.test(body);
  if (!hasDigit || !hasLetter) return false;
  const separators = body.replace(/[A-Za-z0-9]/g, "").length;
  return separators <= body.length / 8;
}

function isEmailLocalChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 46 || // .
    code === 95 || // _
    code === 37 || // %
    code === 43 || // +
    code === 45 // -
  );
}

function isDomainChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 46 ||
    code === 45
  );
}

/** E-mails por varredura manual: custo linear, sem o backtracking das regex de e-mail. */
function redactEmails(text: string): string {
  let at = text.indexOf("@");
  if (at === -1) return text;
  let out = "";
  let copiedUpTo = 0;
  while (at !== -1) {
    let start = at;
    while (start > copiedUpTo && at - start < 64 && isEmailLocalChar(text.charCodeAt(start - 1)))
      start--;
    let end = at + 1;
    while (end < text.length && end - at < 256 && isDomainChar(text.charCodeAt(end))) end++;
    const domain = text.slice(at + 1, end);
    const labels = domain.split(".");
    const validDomain =
      labels.length >= 2 && labels.every((label) => label.length > 0 && label.length <= 63);
    if (start < at && validDomain) {
      out += text.slice(copiedUpTo, start) + REDACTED;
      copiedUpTo = end;
      at = text.indexOf("@", end);
    } else {
      at = text.indexOf("@", at + 1);
    }
  }
  return out + text.slice(copiedUpTo);
}

/** Padrões de segredo que valem em qualquer trecho de texto (sem tratar URLs nem cookies). */
function redactSecretPatterns(text: string): string {
  return redactEmails(
    text
      .replace(JWT, REDACTED)
      .replace(KEY_PREFIXES, REDACTED)
      .replace(BEARER, `Bearer ${REDACTED}`)
      .replace(HEX_RUN, REDACTED)
      .replace(OPAQUE_RUN, (run) => (looksLikeOpaqueToken(run) ? REDACTED : run)),
  );
}

function redactPathSegment(segment: string): string {
  if (segment.length === 0) return segment;
  // Parte gigante: não passa pelas regex (custo), é redigida inteira.
  if (segment.length > MAX_URL_PART_LENGTH) return REDACTED;
  const redacted = redactSecretPatterns(segment);
  if (redacted !== segment) return redacted;
  // Segmento codificado (`ana%40example.com`): se o texto decodificado tem segredo, troca o segmento todo.
  if (segment.includes("%")) {
    try {
      const decoded = decodeURIComponent(segment);
      if (redactSecretPatterns(decoded) !== decoded) return REDACTED;
    } catch {
      return REDACTED; // percent-encoding inválido: não dá para provar que é inofensivo
    }
  }
  return segment;
}

/**
 * Mantém origem + path. Na query, mantém as chaves e troca os valores por `[redacted]`.
 * Remove fragmento e userinfo. Padrões de token valem também para segmentos do path.
 * Nunca lança: URL inválida (ou de esquema não web) vira `[invalid-url]`.
 */
export function redactUrl(input: unknown): string {
  if (typeof input !== "string" || input.length > MAX_REDACT_URL_LENGTH) return INVALID_URL;
  try {
    const url = new URL(input);
    if (!REDACTABLE_SCHEMES.has(url.protocol) || url.hostname === "") return INVALID_URL;

    const path = url.pathname.split("/").map(redactPathSegment).join("/");
    let query = "";
    if (url.search.length > 1) {
      query =
        "?" +
        url.search
          .slice(1)
          .split("&")
          .filter((pair) => pair.length > 0)
          .map((pair) => {
            const eq = pair.indexOf("=");
            const key = eq === -1 ? pair : pair.slice(0, eq);
            return `${redactPathSegment(key)}=${REDACTED}`;
          })
          .join("&");
    }
    return `${url.protocol}//${url.host}${path}${query}`;
  } catch {
    return INVALID_URL;
  }
}

/** Remove pontuação final que não faz parte da URL dentro de uma frase. */
function splitTrailingPunctuation(match: string): [string, string] {
  let end = match.length;
  while (end > 0) {
    const ch = match.charAt(end - 1);
    if (".,;:!?".includes(ch)) {
      end--;
    } else if (ch === ")" && !match.slice(0, end).includes("(")) {
      end--;
    } else {
      break;
    }
  }
  return [match.slice(0, end), match.slice(end)];
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  if (maxLength <= 0) return "";
  let kept = text.slice(0, maxLength - 1);
  const last = kept.charCodeAt(kept.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) kept = kept.slice(0, -1); // não corta um par substituto ao meio
  return `${kept}…`;
}

/**
 * Redige e-mails, JWT, `Bearer …`, hex/base64 de 32+ caracteres, `sk-…`, `sb_secret_…`, `sb_publishable_…`
 * e tudo depois de `cookie:`/`set-cookie:`. URLs dentro do texto passam por `redactUrl`.
 * A redação acontece ANTES do truncamento, para um segredo não ficar pela metade no limite.
 */
export function redactText(input: string, options?: { maxLength?: number }): string {
  if (typeof input !== "string") return "";
  const requested = options?.maxLength;
  const maxLength =
    typeof requested === "number" && !Number.isNaN(requested)
      ? Math.min(Math.max(Math.floor(requested), 0), ABSOLUTE_MAX_TEXT_LENGTH)
      : DEFAULT_MAX_TEXT_LENGTH;
  // Limita o trabalho em entradas gigantes. A folga cobre um segredo que cruza o limite de truncamento.
  const workLimit = maxLength * 2 + 4096;
  const work = input.length > workLimit ? input.slice(0, workLimit) : input;

  const withoutCookies = work.replace(
    COOKIE_LINE,
    (m) => `${m.slice(0, m.indexOf(":") + 1)} ${REDACTED}`,
  );
  const withUrls = withoutCookies.replace(URL_IN_TEXT, (match) => {
    const [candidate, trailing] = splitTrailingPunctuation(match);
    return redactUrl(candidate) + trailing;
  });
  return truncate(redactSecretPatterns(withUrls), maxLength);
}

type PlainObject = Record<string, unknown>;

function redactNode(value: unknown, depth: number, ancestors: WeakSet<object>): unknown {
  if (typeof value === "string") return redactText(value);
  if (value === null || value === undefined) return value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString(); // JSON.stringify não aceita bigint
  if (typeof value !== "object") return "[unsupported]"; // function, symbol

  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (depth >= MAX_EVIDENCE_DEPTH) return "[truncated]";
  if (ancestors.has(value)) return "[circular]";

  ancestors.add(value);
  try {
    if (Array.isArray(value)) return value.map((item) => redactNode(item, depth + 1, ancestors));

    const out: PlainObject = {};
    for (const key of Object.keys(value)) {
      const child = (value as PlainObject)[key];
      // defineProperty evita que a chave "__proto__" troque o protótipo da cópia.
      Object.defineProperty(out, key, {
        value: SENSITIVE_KEY.test(key) ? REDACTED : redactNode(child, depth + 1, ancestors),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Devolve uma CÓPIA da evidência, sem mutar a original. Troca por `[redacted]` o valor de chaves sensíveis
 * (`token`, `secret`, `password`, `cookie`, `authorization`, `session`, `api_key`...), aplica `redactText`
 * às strings (URLs com query, e-mails e tokens em mensagens de console) e limita a profundidade a 8 níveis.
 */
export function redactEvidence<T>(input: T): T {
  return redactNode(input, 0, new WeakSet()) as T;
}
