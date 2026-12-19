import { NextResponse, type NextRequest } from "next/server";
import { AUTH_NEXT_COOKIE } from "@/lib/auth/constants";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * Destino dos links de e-mail do Supabase (confirmação de conta e reset de senha, fluxo PKCE).
 * Troca o `code` por uma sessão e redireciona. O destino vem de um cookie curto (reset de senha)
 * ou de `?next=`, e sempre passa por `safeNextPath` (anti open redirect).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");

  const fail = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("error", "link_expired");
    return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  };

  if (!code) return fail();

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return fail();

  const cookieNext = request.cookies.get(AUTH_NEXT_COOKIE)?.value;
  const destination = safeNextPath(cookieNext ?? searchParams.get("next"), DEFAULT_AFTER_LOGIN);

  const url = request.nextUrl.clone();
  const target = new URL(destination, url);
  const response = NextResponse.redirect(target, {
    headers: { "Cache-Control": "private, no-store" },
  });
  if (cookieNext) response.cookies.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });
  return response;
}
