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
