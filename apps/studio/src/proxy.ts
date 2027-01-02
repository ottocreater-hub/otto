import { NextResponse, type NextRequest } from "next/server";
import { localeCookie } from "@/i18n/cookie";
import { LOCALE_COOKIE, localeFromSegment, segmentOf, type Locale } from "@/i18n/locales";
import { trustedCountryHeader } from "@/i18n/country-header";
import { negotiateLocale } from "@/i18n/negotiate";
import { classifyPath, hasScreen, notFoundPath, type RouteDecision } from "@/i18n/routing";
import {
  DESKTOP_NEXT_COOKIE,
  DESKTOP_SEEN_COOKIE,
  desktopAuthorizePath,
  desktopCookie,
  desktopSeenCookie,
  parseDesktopRequest,
  pendingDesktopPath,
} from "@/lib/auth/desktop";
import {
  DEFAULT_AFTER_LOGIN,
  DESKTOP_AUTHORIZE_PATH,
  isGuestOnlyPath,
  isProtectedPath,
} from "@/lib/auth/paths";
import { asSocialProvider, loginErrorFor, SOCIAL_COOKIE } from "@/lib/auth/social";
import { redirectWithCookies, rewriteWithCookies, updateSession } from "@/lib/supabase/proxy";

const NO_STORE = "private, no-store";
/** Idioma de quem não está num URL com prefixo: cookie, país, Accept-Language, `en`. */
function negotiate(request: NextRequest, countryHeader: string | null) {
  return negotiateLocale({
    cookie: request.cookies.get(LOCALE_COOKIE)?.value,
    country: countryHeader ? request.headers.get(countryHeader) : null,
    acceptLanguage: request.headers.get("accept-language"),
  });
}

/**
 * Requisição de pré-carregamento. O Next 16 REMOVE `next-router-prefetch` (e `rsc`) antes de o proxy
 * rodar, então esse cabeçalho só aparece em outros runtimes; mesmo assim é checado. Os sinais que
 * chegam de verdade: `purpose`/`sec-purpose` (`<link rel=prefetch>`) e `Sec-Fetch-Mode`/`Sec-Fetch-Dest`
 * (o `fetch()` do prefetch do Next sai com mode `cors` e dest `empty`; a navegação real, com `navigate`
 * e `document`). Esses `Sec-Fetch-*` o navegador põe sozinho e o JS da página não consegue forjar.
 * Sem `Sec-Fetch-*` (curl, navegador antigo) vale como navegação.
 */
export function isPrefetch(request: NextRequest): boolean {
  const { headers } = request;
  const mode = headers.get("sec-fetch-mode")?.toLowerCase();
  const dest = headers.get("sec-fetch-dest")?.toLowerCase();
  return (
    headers.has("next-router-prefetch") ||
    /prefetch/i.test(headers.get("purpose") ?? "") ||
    /prefetch/i.test(headers.get("sec-purpose") ?? "") ||
    (mode !== undefined && mode !== "navigate") ||
    (dest !== undefined && dest !== "document")
  );
}

/** Respostas que dependem de cookie ou de negociação nunca vão para cache compartilhado. */
function markPrivate(response: NextResponse, countryHeader: string | null): NextResponse {
  response.headers.set("Cache-Control", NO_STORE);
  const vary = ["Cookie", "Accept-Language"];
  if (countryHeader) vary.push(countryHeader);
  response.headers.set("Vary", vary.join(", "));
  return response;
}

/**
 * A pessoa largou o pedido do aplicativo? Só vale em navegação de verdade (nunca prefetch nem POST): abrir o início do
 * site ou uma tela do app, ou chegar de fora (endereço digitado, favorito, outro site) numa tela de visitante sem o
 * pedido no endereço. Criar conta ou trocar a senha anda por links internos e mantém o cookie, e ler a política de
 * privacidade também. Esquecer nunca libera nada: o cookie só escolhe o destino depois do login.
 */
function leftDesktopFlow(request: NextRequest, decision: RouteDecision): boolean {
  if (request.method !== "GET" || isPrefetch(request)) return false;
  const { cookies } = request;
  if (!cookies.has(DESKTOP_NEXT_COOKIE) && !cookies.has(DESKTOP_SEEN_COOKIE)) return false;
  if (decision.type === "root") return true;
  if (decision.type === "public-prefixed") return !request.nextUrl.pathname.endsWith("/privacy");
  if (decision.type !== "rewrite") return false;

  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== DESKTOP_AUTHORIZE_PATH && isProtectedPath(pathname)) return true;
  if (!isGuestOnlyPath(pathname)) return false;
  // Sem o cabeçalho (navegador antigo) não dá para saber de onde veio: guarda.
  const site = request.headers.get("sec-fetch-site");
  if (site === null || site === "same-origin") return false;
  // `error` é o aviso de link de e-mail vencido, que ainda faz parte do fluxo.
  return !pendingDesktopPath(searchParams.get("next")) && !searchParams.has("error");
}

/**
 * Um pedido vencido do Google volta para a página inicial (o endereço do site no Auth), com o erro no
 * endereço. Vai para Entrar, sem levar nada do que veio.
 */
function providerErrorOnHome(request: NextRequest): URL | null {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname !== "/" || !searchParams.has("error")) return null;
  if (!searchParams.has("error_code") && !searchParams.has("error_description")) return null;
  const url = new URL("/login", request.url);
  const provider = asSocialProvider(request.cookies.get(SOCIAL_COOKIE)?.value);
  url.search = new URLSearchParams(loginErrorFor(searchParams, provider)).toString();
  return url;
}

/**
 * Proxy (antigo middleware, renomeado no Next 16): renova a sessão, escolhe o idioma e aplica
 * os redirects de auth. A checagem de auth não fica só aqui nem só no layout: cada leitura de
 * dados confia no RLS.
 *
 * Ordem: sessão → rotas sem idioma → rota com prefixo numa rota de cookie (308 sem prefixo,
 * antes do auth) → redirects de auth sobre o caminho externo → negociação → rewrite/redirect.
 */
export async function proxy(request: NextRequest) {
  // API do conector MCP: autentica só por `Authorization: Bearer`. Nada de sessão, cookie nem idioma aqui,
  // e nenhuma chamada ao Auth do Supabase antes da rota.
  const apiPath = request.nextUrl.pathname;
  if (apiPath === "/api/mcp" || apiPath.startsWith("/api/mcp/")) return NextResponse.next();
  // Troca do código do aplicativo: a rota grava a sessão nova; renovar aqui um cookie velho só atrapalharia.
  if (apiPath === "/desktop/exchange") return NextResponse.next();
  // Versão publicada do aplicativo: resposta pública e igual para todos, sem sessão.
  if (apiPath === "/desktop/latest") return NextResponse.next();

  // Com mais de 5 minutos no Google, o Auth não volta ao /auth/callback: manda para a raiz do site.
  // Segue para o callback, que trata a volta como as outras, sem largar o pedido do aplicativo.
  if (apiPath === "/" && request.nextUrl.searchParams.get("error_code") === "bad_oauth_state") {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url, { headers: { "Cache-Control": NO_STORE } });
  }

  const session = await updateSession(request);
  const providerError = providerErrorOnHome(request);
  if (providerError) {
    const redirect = redirectWithCookies(providerError, session.response);
    redirect.cookies.delete(SOCIAL_COOKIE);
    return markPrivate(redirect, trustedCountryHeader());
  }
  const decision = classifyPath(request.nextUrl.pathname);
  const result = route(request, session, decision);
  if (leftDesktopFlow(request, decision)) {
    result.cookies.delete(DESKTOP_NEXT_COOKIE);
    result.cookies.delete(DESKTOP_SEEN_COOKIE);
  }
  return result;
}

/** O que responder a um pedido, já com a sessão renovada. */
function route(
  request: NextRequest,
  { response, isAuthenticated }: Awaited<ReturnType<typeof updateSession>>,
  decision: RouteDecision,
): NextResponse {
  const { pathname, search } = request.nextUrl;

  if (decision.type === "pass") return response;

  const countryHeader = trustedCountryHeader();

  if (decision.type === "cookie-route-prefixed") {
    // `/pt/login` e `/pt/signup` (links de e-mail e da landing): grava o idioma e cai na rota sem prefixo.
    const target = request.nextUrl.clone();
    target.pathname = decision.rest;
    const redirect = redirectWithCookies(target, response, 308);
    // Prefetch (Next ou `<link rel=prefetch>`) nunca escolhe idioma: só a navegação real e o seletor gravam.
    if (!isPrefetch(request)) redirect.cookies.set(localeCookie(decision.locale));
    return redirect;
  }

  if (decision.type === "public-prefixed" || decision.type === "unknown-prefixed") {
    // O caminho já tem o idioma: só muda a resposta quando não há tela nele.
    const [, segment = "", ...rest] = pathname.split("/");
    const locale = localeFromSegment(segment);
    if (!locale || hasScreen(rest.map((part) => `/${part}`).join(""))) return response;
    return notFoundRewrite(request, response, locale);
  }

  if (
    decision.type === "root" ||
    decision.type === "legacy-waitlist" ||
    decision.type === "bare-privacy"
  ) {
    // `/` e `/privacy` escolhem um idioma por visitante (307, nunca cacheável); `/waitlist` é a URL antiga (308).
    const target = request.nextUrl.clone();
    const segment = segmentOf(negotiate(request, countryHeader));
    const page = { root: "", "legacy-waitlist": "/waitlist", "bare-privacy": "/privacy" };
    target.pathname = `/${segment}${page[decision.type]}`;
    const status = decision.type === "legacy-waitlist" ? 308 : 307;
    return markPrivate(redirectWithCookies(target, response, status), countryHeader);
  }

  // decision.type === "rewrite": rotas de auth e do app, e qualquer outro caminho sem prefixo.
  if (!isAuthenticated && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    const redirect = redirectWithCookies(loginUrl, response);
    // O pedido do aplicativo também fica num cookie curto, para sobreviver a criar conta ou trocar a senha.
    if (pathname === DESKTOP_AUTHORIZE_PATH) {
      const { searchParams } = request.nextUrl;
      const desktop = parseDesktopRequest(
        searchParams.get("state"),
        searchParams.get("code_challenge"),
      );
      if (desktop) {
        redirect.cookies.set(DESKTOP_NEXT_COOKIE, desktopAuthorizePath(desktop), desktopCookie());
        redirect.cookies.set(DESKTOP_SEEN_COOKIE, "1", desktopSeenCookie());
      }
    }
    return redirect;
  }

  if (isAuthenticated && isGuestOnlyPath(pathname)) {
    const appUrl = request.nextUrl.clone();
    appUrl.pathname = DEFAULT_AFTER_LOGIN;
    appUrl.search = "";
    return redirectWithCookies(appUrl, response);
  }

  const locale = negotiate(request, countryHeader);
  if (!hasScreen(pathname)) {
    return markPrivate(notFoundRewrite(request, response, locale), countryHeader);
  }
  const target = request.nextUrl.clone();
  target.pathname = `/${segmentOf(locale)}${pathname}`;
  return markPrivate(rewriteWithCookies(target, response, request), countryHeader);
}

/** O endereço continua o digitado; a resposta é a 404 do idioma. */
function notFoundRewrite(request: NextRequest, response: NextResponse, locale: Locale) {
  const target = request.nextUrl.clone();
  target.pathname = notFoundPath(locale);
  return rewriteWithCookies(target, response, request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
