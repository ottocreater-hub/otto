import { NextResponse, type NextRequest } from "next/server";

/**
 * Alvo do botão "Entrar pelo navegador". O aplicativo intercepta a navegação antes de ela sair; quem chega aqui
 * (um navegador comum) volta para o login.
 */
export function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
}
