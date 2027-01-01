/** Rotas que exigem sessão. O redirect acontece no src/proxy.ts; cada leitura de dados ainda confia no RLS. */
const PROTECTED_PREFIXES = [
  "/today",
  "/board",
  "/calendar",
  "/numbers",
  "/series",
  "/cards",
  "/connect",
  "/welcome",
  "/create-password",
] as const;

/** Rotas só para quem NÃO tem sessão (quem já entrou vai para o dashboard). */
const GUEST_ONLY_PATHS = ["/login", "/signup", "/forgot-password"] as const;

export const DEFAULT_AFTER_LOGIN = "/today";

/** Página do navegador que autoriza o aplicativo. Exige sessão; vale só este caminho, sem subrotas. */
export const DESKTOP_AUTHORIZE_PATH = "/desktop/authorize";

/** "O pedido do aplicativo venceu". Abre com ou sem sessão: não é protegida nem só para visitante. */
export const DESKTOP_EXPIRED_PATH = "/desktop/expired";

/** Route handler que limpa uma sessão inválida e manda para /login (ver app/auth/session-expired). */
export const SESSION_EXPIRED_PATH = "/auth/session-expired";

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isProtectedPath(pathname: string): boolean {
  if (pathname === DESKTOP_AUTHORIZE_PATH) return true;
  return PROTECTED_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix));
}

export function isGuestOnlyPath(pathname: string): boolean {
  return GUEST_ONLY_PATHS.some((path) => matchesPrefix(pathname, path));
}

/**
 * Aceita apenas caminhos internos do app em `?next=`. Evita open redirect:
 * recusa `//host`, `/\host`, esquemas, caracteres de controle e caminhos fora de rotas protegidas
 * ou da página de reset de senha. Qualquer coisa duvidosa volta para o dashboard.
 */
export function safeNextPath(next: unknown, fallback: string = DEFAULT_AFTER_LOGIN): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;

  let url: URL;
  try {
    url = new URL(next, "http://otto.invalid");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://otto.invalid") return fallback;
  if (!isProtectedPath(url.pathname) && url.pathname !== "/reset-password") return fallback;
  return `${url.pathname}${url.search}`;
}
