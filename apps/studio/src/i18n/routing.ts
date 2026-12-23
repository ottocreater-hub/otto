import { isGuestOnlyPath, isProtectedPath } from "@/lib/auth/paths";
import { localeFromSegment, type Locale } from "@/i18n/locales";

/** Rotas públicas com prefixo de idioma, depois do prefixo: a landing (`""`) e a lista de espera. */
const PUBLIC_PREFIXED_REST: readonly string[] = ["", "/waitlist"];

/** Rotas sem prefixo cujo idioma vem do cookie (além das protegidas e das só para visitantes). */
const EXTRA_COOKIE_ROUTES = ["/reset-password", "/confirm"] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Rotas de auth e do app: no URL ficam sem prefixo. */
export function isCookieRoute(pathname: string): boolean {
  return (
    isProtectedPath(pathname) ||
    isGuestOnlyPath(pathname) ||
    EXTRA_COOKIE_ROUTES.some((route) => matchesPrefix(pathname, route))
  );
}

export type RouteDecision =
  /** `/api`, `/auth/callback`, `/auth/session-expired`, `/desktop/login|exchange`, arquivos: sem idioma. */
  | { type: "pass" }
  /** `/`: negocia e redireciona. */
  | { type: "root" }
  /** `/waitlist` (URL antiga): negocia e redireciona para `/{idioma}/waitlist`. */
  | { type: "legacy-waitlist" }
  /** `/pt`, `/pt/waitlist`: o idioma é o do URL. */
  | { type: "public-prefixed"; locale: Locale }
  /** `/pt/board`: grava o cookie e volta para a rota sem prefixo (`rest`). */
  | { type: "cookie-route-prefixed"; locale: Locale; rest: string }
  /** `/pt/qualquer-outra-coisa`: segue para o Next, que responde 404 no idioma do URL. */
  | { type: "unknown-prefixed" }
  /** `/login`, `/board`... (e qualquer outro caminho sem prefixo): rewrite interno. */
  | { type: "rewrite" };

/** Decide o que o proxy faz com um caminho. Função pura, só olha o `pathname`. */
export function classifyPath(pathname: string): RouteDecision {
  if (pathname === "/api" || pathname.startsWith("/api/")) return { type: "pass" };
  if (pathname === "/auth/callback" || pathname === "/auth/session-expired")
    return { type: "pass" };
  // Login do aplicativo: route handlers sem idioma (a página /desktop/authorize tem idioma).
  if (pathname === "/desktop/login" || pathname === "/desktop/exchange") return { type: "pass" };
  if (pathname.startsWith("/_next/")) return { type: "pass" };
  if (pathname === "/") return { type: "root" };
  if (pathname === "/waitlist") return { type: "legacy-waitlist" };

  const [, first = "", ...others] = pathname.split("/");
  const rest = others.length > 0 ? `/${others.join("/")}` : "";
  const locale = localeFromSegment(first);
  if (locale) {
    if (PUBLIC_PREFIXED_REST.includes(rest)) return { type: "public-prefixed", locale };
    if (isCookieRoute(rest)) return { type: "cookie-route-prefixed", locale, rest };
    return { type: "unknown-prefixed" };
  }

  // Arquivo estático de metadata (robots.txt, sitemap.xml...) não tem idioma.
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (lastSegment.includes(".")) return { type: "pass" };
  return { type: "rewrite" };
}
