import { NextResponse, type NextRequest } from "next/server";
import { AUTH_NEXT_COOKIE } from "@/lib/auth/constants";
import { DESKTOP_NEXT_COOKIE, pendingDesktopPath } from "@/lib/auth/desktop";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

/** HEAD (antivírus, pré-visualização de link) não troca código nem cria sessão. Sem isto o Next rodaria o GET. */
export function HEAD() {
  return new NextResponse(null, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Destino dos links de e-mail do Supabase (confirmação de conta e reset de senha, fluxo PKCE).
 * Troca o `code` por uma sessão e redireciona. O destino vem de um cookie curto (reset de senha)
 * ou de `?next=`, e sempre passa por `safeNextPath` (anti open redirect).
 *
 * O e-mail de recuperação traz `token_hash` em vez de `code`: o `code` do PKCE só vale no navegador que pediu, e é comum
 * pedir no computador e abrir o e-mail no celular. Só o tipo `recovery` é aceito, e o GET não o consome: ele vai para a
 * página /confirm, onde o botão "Continuar" faz o POST. (Os e-mails novos já apontam direto para lá.)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("type") === "recovery" ? searchParams.get("token_hash") : null;

  const fail = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("error", "link_expired");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  };

  if (tokenHash) {
    const url = request.nextUrl.clone();
    url.pathname = "/confirm";
    url.search = "";
    url.searchParams.set("token_hash", tokenHash);
    url.searchParams.set("type", "recovery");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!code) return fail();

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail();

  const cookieNext = request.cookies.get(AUTH_NEXT_COOKIE)?.value;
  const desktopNext = pendingDesktopPath(request.cookies.get(DESKTOP_NEXT_COOKIE)?.value);
  const destination = safeNextPath(
    cookieNext ?? searchParams.get("next") ?? desktopNext,
    DEFAULT_AFTER_LOGIN,
  );

  const url = request.nextUrl.clone();
  const target = new URL(destination, url);
  const response = NextResponse.redirect(target, {
    headers: { "Cache-Control": "private, no-store" },
  });
  if (cookieNext) response.cookies.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });
  return response;
}
