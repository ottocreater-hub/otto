/**
 * Política de URL do alvo do scan (SSRF, camadas 1 e 2 do plano da Semana 1, seção 5.2).
 *
 * Esta camada trabalha só com a STRING da URL e serve para dar feedback rápido ao usuário e
 * para a revalidação do orchestrator. Ela NÃO é a defesa autoritativa: quem decide pelo IP
 * resolvido é o egress-proxy (camada 3) e a rede Docker (camada 4).
 *
 * Puro (sem Node), roda no browser e no worker. Nunca lança exceção.
 *
 * Regras (plano 5.2 e esclarecimentos 7.1):
 * - https sempre; http só com `allowHttp` (default da função: false, falha fechada).
 * - Sem userinfo. Sem porta explícita além da padrão (a porta padrão some na normalização).
 * - Sem IP literal (decimal, hex, octal, IPv6, mapeado...). O WHATWG `URL` normaliza antes.
 * - Nome precisa ter ponto; bloqueia localhost, *.localhost, *.local, *.internal, *.home.arpa, *.lan.
 * - Um ponto final é removido (`example.com.`); dois ou mais são rejeitados.
 * - Máximo de 2048 caracteres. O fragmento (`#...`) é descartado.
 *
 * O `URL` do Node aceita formas que criam diferencial de parser com o CHECK do banco
 * (`\n` e `\t` dentro do host, `https:example.com`, barra invertida, rótulo vazio ou longo).
 * Por isso essas formas são rejeitadas no texto bruto, ANTES de chamar `new URL`.
 */

export type TargetUrlErrorReason =
  | "invalid_url"
  | "url_too_long"
  | "scheme_not_allowed"
  | "userinfo_not_allowed"
  | "port_not_allowed"
  | "ip_literal_not_allowed"
  | "hostname_blocked"
  | "hostname_invalid";

export type ParseTargetUrlOptions = {
  /** Aceita `http://` (porta 80) além de `https://`. Default da função: false. */
  allowHttp?: boolean;
};

export type ParseTargetUrlResult =
  { ok: true; url: URL; href: string } | { ok: false; reason: TargetUrlErrorReason };

/**
 * Configuração única usada pela web e pelo worker. O valor vem da decisão D5 (dono):
 * hoje aceita http e https. Se a decisão virar "só HTTPS", muda uma linha aqui.
 */
export const TARGET_URL_POLICY = { allowHttp: true } as const satisfies ParseTargetUrlOptions;

export const MAX_TARGET_URL_LENGTH = 2048;

const MAX_HOSTNAME_LENGTH = 253;
const MAX_LABEL_LENGTH = 63;

/** Sufixos de nome que nunca são alvo público. Comparados com o nome já normalizado. */
const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan"] as const;
const BLOCKED_HOSTS = new Set(["localhost", "home.arpa"]);

// Espaço, controle (inclui \n \t \r \0), DEL, C1 e barra invertida: nunca são válidos numa URL de alvo.
// eslint-disable-next-line no-control-regex
const FORBIDDEN_RAW_CHARS = /[\s\u0000-\u001f\u007f-\u009f\\]/;
const SCHEME_PREFIX = /^([A-Za-z][A-Za-z0-9+.-]*):/;
const DOTTED_QUAD = /^\d+\.\d+\.\d+\.\d+$/;
const VALID_LABEL = /^[a-z0-9_-]+$/;

const fail = (reason: TargetUrlErrorReason): ParseTargetUrlResult => ({ ok: false, reason });

export function isBlockedHostname(hostname: string): boolean {
  return (
    BLOCKED_HOSTS.has(hostname) || BLOCKED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
}

/** Valida e normaliza a URL do alvo. `href` sai sem fragmento e sem ponto final no nome. */
export function parseTargetUrl(
  input: unknown,
  options?: ParseTargetUrlOptions,
): ParseTargetUrlResult {
  const allowHttp = options?.allowHttp === true;

  if (typeof input !== "string") return fail("invalid_url");
  const raw = input.trim();
  if (raw.length === 0) return fail("invalid_url");
  if (raw.length > MAX_TARGET_URL_LENGTH) return fail("url_too_long");
  if (FORBIDDEN_RAW_CHARS.test(raw)) return fail("invalid_url");

  const scheme = SCHEME_PREFIX.exec(raw)?.[1]?.toLowerCase();
  if (scheme === undefined) return fail("invalid_url");
  if (scheme !== "https" && !(scheme === "http" && allowHttp)) return fail("scheme_not_allowed");

  // Exige "https://" ou "http://" literal e um host logo depois (rejeita `https:example.com`, `https:///x`).
  const afterScheme = raw.slice(scheme.length + 1);
  if (!afterScheme.startsWith("//") || afterScheme.startsWith("///")) return fail("invalid_url");

  // Qualquer "@" na autoridade é userinfo (mesmo vazio). Reproduz o que o CHECK do banco enxerga.
  const authority = afterScheme.slice(2).split(/[/?#]/, 1)[0] ?? "";
  if (authority.includes("@")) return fail("userinfo_not_allowed");

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail("invalid_url");
  }

  if (url.username !== "" || url.password !== "") return fail("userinfo_not_allowed");
  // A porta padrão já foi removida pelo WHATWG. Qualquer porta que sobrou é explícita e não padrão.
  if (url.port !== "") return fail("port_not_allowed");

  let hostname = url.hostname;
  if (hostname.startsWith("[") || DOTTED_QUAD.test(hostname.replace(/\.$/, ""))) {
    return fail("ip_literal_not_allowed");
  }

  // Remove UM ponto final. Os demais problemas de nome aparecem nas checagens seguintes.
  if (hostname.endsWith(".")) hostname = hostname.slice(0, -1);

  if (isBlockedHostname(hostname)) return fail("hostname_blocked");
  if (
    hostname.length === 0 ||
    hostname.length > MAX_HOSTNAME_LENGTH ||
    !hostname.includes(".") ||
    hostname
      .split(".")
      .some(
        (label) =>
          label.length === 0 || label.length > MAX_LABEL_LENGTH || !VALID_LABEL.test(label),
      )
  ) {
    return fail("hostname_invalid");
  }

  url.hostname = hostname;
  url.hash = "";
  return { ok: true, url, href: url.href };
}
