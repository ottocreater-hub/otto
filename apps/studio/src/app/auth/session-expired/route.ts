import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  DESKTOP_NEXT_COOKIE,
  DESKTOP_SEEN_COOKIE,
  desktopCookie,
  desktopSeenCookie,
  pendingDesktopPath,
} from "@/lib/auth/desktop";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Códigos do Auth que dizem que a sessão não vale mais (usuário apagado, token ou sessão revogados).
 * Qualquer outro erro (rede, 5xx) é falha passageira: não derruba a sessão de ninguém.
 */
const INVALID_SESSION = new Set([
  "user_not_found",
  "session_not_found",
  "session_expired",
  "bad_jwt",
  "refresh_token_not_found",
  "refresh_token_already_used",
]);

/**
 * Destino do SessionGate (`(app)/layout.tsx`) quando o cookie de sessão não leva a um usuário.
 * O proxy só confere a assinatura do token (getClaims), então com o usuário apagado no banco ele
 * ainda vê "logado", manda /login de volta para /board e a tela fica em branco em loop.
 * Server Component não grava cookie; aqui sim: limpa a sessão (só deste navegador) e vai para /login.
 *
 * Só desloga se o Auth confirmar que a sessão é inválida. Sessão boa volta para o dashboard
 * (GET de terceiro não consegue deslogar ninguém) e falha passageira responde 503.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  let error: { code?: string; status?: number } | null = null;
  let hasUser = false;
  try {
    const result = await supabase.auth.getUser();
    hasUser = Boolean(result.data.user);
    error = result.error;
  } catch {
    return NextResponse.json({ code: "auth_unavailable" }, { status: 503, headers: NO_STORE });
  }

  const url = request.nextUrl.clone();
  url.search = "";

  if (hasUser) {
    url.pathname = DEFAULT_AFTER_LOGIN;
    return NextResponse.redirect(url, { headers: NO_STORE });
  }

  // Sessão encerrada em outro aparelho (ou já sem cookie): o supabase-js troca o `session_not_found` do Auth por
  // AuthSessionMissingError (400, sem `code`). Sem este caso a pessoa fica presa no 503.
  const invalid =
    error === null ||
    isAuthSessionMissingError(error) ||
    INVALID_SESSION.has(error.code ?? "") ||
    error.status === 401 ||
    error.status === 403 ||
    error.status === 404;
  if (!invalid) {
    return NextResponse.json({ code: "auth_unavailable" }, { status: 503, headers: NO_STORE });
  }

  await supabase.auth.signOut({ scope: "local" });
  url.pathname = "/login";
  // Mantém o destino (ex.: a autorização do aplicativo), sempre pelo filtro de caminhos internos.
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "");
  if (next) url.searchParams.set("next", next);
  const response = NextResponse.redirect(url, { headers: NO_STORE });
  // O pedido do aplicativo vai também para os cookies, para sobreviver à ida ao Google.
  if (pendingDesktopPath(next)) {
    response.cookies.set(DESKTOP_NEXT_COOKIE, next, desktopCookie());
    response.cookies.set(DESKTOP_SEEN_COOKIE, "1", desktopSeenCookie());
  }
  return response;
}
