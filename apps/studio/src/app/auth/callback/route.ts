import { NextResponse, type NextRequest } from "next/server";
import { AUTH_NEXT_COOKIE } from "@/lib/auth/constants";
import {
  afterSignInPath,
  DESKTOP_NEXT_COOKIE,
  DESKTOP_SEEN_COOKIE,
  pendingDesktopPath,
} from "@/lib/auth/desktop";
import { DEFAULT_AFTER_LOGIN, DESKTOP_EXPIRED_PATH, safeNextPath } from "@/lib/auth/paths";
import { asSocialProvider, loginErrorFor, SOCIAL_COOKIE } from "@/lib/auth/social";
import { createClient } from "@/lib/supabase/server";

/** HEAD (antivírus, pré-visualização de link) não troca código nem cria sessão. Sem isto o Next rodaria o GET. */
export function HEAD() {
  return new NextResponse(null, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Destino dos links de e-mail do Supabase (confirmação de conta e reset de senha) e da volta do Google,
 * sempre no fluxo PKCE. Troca o `code` por uma sessão e redireciona. O destino vem de um cookie curto (reset de senha
 * ou o clique no provedor) ou de `?next=`, e sempre passa por `safeNextPath` (anti open redirect).
 *
 * O e-mail de recuperação traz `token_hash` em vez de `code`: o `code` do PKCE só vale no navegador que pediu, e é comum
 * pedir no computador e abrir o e-mail no celular. Só o tipo `recovery` é aceito, e o GET não o consome: ele vai para a
 * página /confirm, onde o botão "Continuar" faz o POST. (Os e-mails novos já apontam direto para lá.)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("type") === "recovery" ? searchParams.get("token_hash") : null;

  const provider = asSocialProvider(request.cookies.get(SOCIAL_COOKIE)?.value);
  const cookieNext = request.cookies.get(AUTH_NEXT_COOKIE)?.value;
  const desktopNext = pendingDesktopPath(request.cookies.get(DESKTOP_NEXT_COOKIE)?.value);
  const fromApp = request.cookies.has(DESKTOP_SEEN_COOKIE);

  /** O pedido do aplicativo venceu: avisa uma vez, em vez de abrir o quadro ou o login. */
  const expired = () => {
    const url = request.nextUrl.clone();
    url.pathname = DESKTOP_EXPIRED_PATH;
    url.search = "";
    url.hash = "";
    const response = NextResponse.redirect(url, {
      headers: { "Cache-Control": "private, no-store" },
    });
    response.cookies.delete(DESKTOP_NEXT_COOKIE);
    response.cookies.delete(DESKTOP_SEEN_COOKIE);
    if (provider) response.cookies.delete(SOCIAL_COOKIE);
    return response;
  };

  /** Volta para Entrar com o aviso certo. Nada do que o Auth mandou é repassado. */
  const fail = (params: URLSearchParams) => {
    if (fromApp && !desktopNext && !cookieNext) return expired();
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = new URLSearchParams(loginErrorFor(params, provider)).toString();
    // O destino do clique no provedor segue junto, para tentar de novo sem perder o lugar.
    const next = provider && cookieNext ? safeNextPath(cookieNext, "") : "";
    if (next && next !== "/reset-password") url.searchParams.set("next", next);
    const response = NextResponse.redirect(url, {
      headers: { "Cache-Control": "private, no-store" },
    });
    if (provider) response.cookies.delete(SOCIAL_COOKIE);
    return response;
  };

  if (tokenHash) {
    const url = request.nextUrl.clone();
    url.pathname = "/confirm";
    url.search = "";
    url.searchParams.set("token_hash", tokenHash);
    url.searchParams.set("type", "recovery");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!code) return fail(searchParams);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return fail(new URLSearchParams(provider ? { error: "server_error" } : {}));
  }

  const destination = cookieNext
    ? safeNextPath(cookieNext)
    : afterSignInPath(searchParams.get("next"), desktopNext, fromApp, DEFAULT_AFTER_LOGIN);
  if (destination === DESKTOP_EXPIRED_PATH) return expired();

  const url = request.nextUrl.clone();
  const target = new URL(destination, url);
  const response = NextResponse.redirect(target, {
    headers: { "Cache-Control": "private, no-store" },
  });
  if (cookieNext) response.cookies.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });
  if (provider) response.cookies.delete(SOCIAL_COOKIE);
  return response;
}
