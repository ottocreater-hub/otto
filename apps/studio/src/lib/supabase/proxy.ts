import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@dino/shared";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Renova a sessão do Supabase a cada request e informa se há usuário autenticado.
 * Chamado só pelo src/proxy.ts. Devolve a resposta com os cookies atualizados;
 * quem redirecionar precisa copiar esses cookies (ver `redirectWithCookies`).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseConfig();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Não colocar código entre createServerClient e getClaims: o refresh da sessão acontece aqui.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  return { response, isAuthenticated };
}

/** Redirect que preserva os cookies de sessão renovados em `from`. */
export function redirectWithCookies(
  url: URL,
  from: NextResponse,
  status: 307 | 308 = 307,
): NextResponse {
  const redirect = NextResponse.redirect(url, status);
  for (const cookie of from.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}

/**
 * Rewrite interno que preserva os cookies de sessão renovados em `from`.
 * O `request` leva adiante os cookies que o `updateSession` renovou, para a página já ver a sessão nova.
 */
export function rewriteWithCookies(
  url: URL,
  from: NextResponse,
  request: NextRequest,
): NextResponse {
  const rewrite = NextResponse.rewrite(url, { request });
  for (const cookie of from.cookies.getAll()) {
    rewrite.cookies.set(cookie);
  }
  return rewrite;
}
