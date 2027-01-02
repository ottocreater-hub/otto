import {
  DESKTOP_AUTHORIZE_PATH,
  DESKTOP_EXPIRED_PATH,
  isGuestOnlyPath,
  isProtectedPath,
} from "@/lib/auth/paths";
import { localeFromSegment, segmentOf, type Locale } from "@/i18n/locales";

/** Rotas públicas com prefixo de idioma, depois do prefixo: a landing (`""`), a lista de espera e a privacidade. */
const PUBLIC_PREFIXED_REST: readonly string[] = ["", "/waitlist", "/privacy"];

/** Rotas sem prefixo cujo idioma vem do cookie (além das protegidas e das só para visitantes). */
const EXTRA_COOKIE_ROUTES = ["/reset-password", "/confirm", DESKTOP_EXPIRED_PATH] as const;

/** Todas as telas que existem em `app/[locale]`, sem o prefixo. Tela nova entra aqui (o teste cobra). */
const SCREENS: ReadonlySet<string> = new Set([
  "",
  "/today",
  "/board",
  "/calendar",
  "/numbers",
  "/series",
  "/connect",
  "/welcome",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/confirm",
  "/create-password",
  "/privacy",
  DESKTOP_AUTHORIZE_PATH,
  DESKTOP_EXPIRED_PATH,
]);

export function hasScreen(path: string): boolean {
  return SCREENS.has(path) || /^\/cards\/[^/]+$/.test(path);
}

/**
 * A página 404 de cada idioma, para onde o proxy reescreve o que não tem tela: lançar `notFound()` num endereço
 * qualquer, com Cache Components, responde 200.
 */
export const notFoundPath = (locale: Locale): string => `/${segmentOf(locale)}/missing`;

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
  /** `/api`, `/auth/callback`, `/auth/session-expired`, `/desktop/login|exchange|latest`, arquivos: sem idioma. */
  | { type: "pass" }
  /** `/`: negocia e redireciona. */
  | { type: "root" }
  /** `/waitlist` (URL antiga): negocia e redireciona para `/{idioma}/waitlist`. */
  | { type: "legacy-waitlist" }
  /** `/privacy` (endereço curto): negocia e redireciona para `/{idioma}/privacy`. */
  | { type: "bare-privacy" }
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
  // Aplicativo: route handlers sem idioma (a página /desktop/authorize tem idioma).
  if (
    pathname === "/desktop/login" ||
    pathname === "/desktop/exchange" ||
    pathname === "/desktop/latest"
  ) {
    return { type: "pass" };
  }
  if (pathname.startsWith("/_next/")) return { type: "pass" };
  if (pathname === "/") return { type: "root" };
  if (pathname === "/waitlist") return { type: "legacy-waitlist" };
  if (pathname === "/privacy") return { type: "bare-privacy" };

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
