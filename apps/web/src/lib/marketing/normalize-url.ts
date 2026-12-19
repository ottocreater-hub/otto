/**
 * Normaliza o que a pessoa digitou no campo da landing: sem `https://`, acrescenta; só aceita http(s)
 * com um host que tenha ponto (ou localhost). Quem valida de verdade é a tela de novo projeto.
 */
export function normalizeAppUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // Credencial na URL (https://user:pass@host) iria parar no ?url= e no histórico: recusa.
    if (url.username || url.password) return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Destino do envio: `/projects/new?url=…`. O proxy manda quem não tem sessão para o login. */
export function newProjectHref(url: string): string {
  return `/projects/new?url=${encodeURIComponent(url)}`;
}
