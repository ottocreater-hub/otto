import type { AppConfig } from "./config";

/**
 * - internal: abre dentro da janela (só a origem exata do Otto).
 * - download: baixa o arquivo, sem sair da página.
 * - external: abre no navegador da pessoa.
 * - block: não faz nada.
 */
export type Destination = "internal" | "download" | "external" | "block";

type Rules = Pick<AppConfig, "appOrigin" | "storageOrigins">;

const SIGNED_OBJECT_PATH = "/storage/v1/object/sign/";

function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** Compara protocolo e origem: `blob:https://…` tem a mesma origem, mas não é a página do Otto. */
function hasOrigin(url: URL, origin: string): boolean {
  const expected = new URL(origin);
  return url.protocol === expected.protocol && url.origin === expected.origin;
}

export function isAppUrl(raw: string, rules: Rules): boolean {
  const url = parse(raw);
  return url !== null && hasOrigin(url, rules.appOrigin);
}

/** Telas com conta aberta, onde os comandos do menu fazem sentido. */
const SIGNED_IN_PATHS = [
  "/today",
  "/board",
  "/calendar",
  "/cards",
  "/connect",
  "/series",
  "/numbers",
];

const isUnder = (pathname: string, paths: string[]) =>
  paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));

export function isSignedInArea(raw: string, rules: Rules): boolean {
  const url = parse(raw);
  return url !== null && hasOrigin(url, rules.appOrigin) && isUnder(url.pathname, SIGNED_IN_PATHS);
}

/** A página de divulgação não abre no app. Só os caminhos exatos: `/pt/login` passa. */
const LANDING_PATHS = ["/", "/pt", "/en", "/es"];

export function isLandingUrl(raw: string, rules: Rules): boolean {
  const url = parse(raw);
  return url !== null && hasOrigin(url, rules.appOrigin) && LANDING_PATHS.includes(url.pathname);
}

/** As telas do próprio app (abrindo, sem internet, espera) são `data:` e saem do histórico. */
export function isStaleHistory(previous: string, next: string, rules: Rules): boolean {
  return previous.startsWith("data:") && isAppUrl(next, rules);
}

/**
 * O que um endereço diz sobre haver conta aberta, só para escolher o desenho das telas do app.
 * Nunca decide acesso. `null`: não muda o que já se sabia.
 */
export function signedInHint(raw: string, rules: Rules): boolean | null {
  const url = parse(raw);
  if (!url || !hasOrigin(url, rules.appOrigin)) return null;
  if (isUnder(url.pathname, [...SIGNED_IN_PATHS, "/welcome"])) return true;
  return isUnder(url.pathname, ["/login", "/signup", "/forgot-password"]) ? false : null;
}

/** Para navegações da própria janela. */
export function classifyNavigation(raw: string, rules: Rules): Destination {
  const url = parse(raw);
  if (!url) return "block";
  if (hasOrigin(url, rules.appOrigin)) return "internal";
  const isSignedDownload =
    rules.storageOrigins.some((origin) => hasOrigin(url, origin)) &&
    url.pathname.startsWith(SIGNED_OBJECT_PATH) &&
    url.searchParams.has("download");
  if (isSignedDownload) return "download";
  return url.protocol === "https:" ? "external" : "block";
}

/** Para pedidos de janela nova: nenhuma é criada, e só `https:` vai para o navegador. */
export function canOpenExternally(raw: string): boolean {
  return parse(raw)?.protocol === "https:";
}
