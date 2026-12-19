/** Ajuda de URL só para a UI. A validação de verdade é do servidor (`parseTargetUrl`). */

/** Tira espaços e acrescenta `https://` quando falta o esquema. Não valida. */
export function normalizeUrlInput(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
}

/** Hostnames de plataformas: `my-saas.lovable.app` → `my-saas`; `acme.com` → `acme`. */
export function suggestProjectName(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (!host.includes(".")) return host.slice(0, 100);
    const first = host.split(".")[0] ?? host;
    return first.slice(0, 100);
  } catch {
    return "";
  }
}

/** Sem esquema, para exibir. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}
