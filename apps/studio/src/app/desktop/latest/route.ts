import { connection, NextResponse } from "next/server";
import { getLatestRelease } from "@/lib/landing/github";

/**
 * A última versão publicada do aplicativo: `{ version, files }`. Público, sem sessão e sem nada de quem pede
 * (o `proxy.ts` nem renova a sessão aqui). O endereço do arquivo não vem daqui: a página monta o link com os
 * nomes fixos.
 */
export async function GET() {
  // Sem isto a resposta seria montada no build e nunca mudaria.
  await connection();
  return NextResponse.json(await getLatestRelease(), {
    headers: { "Cache-Control": "no-store" },
  });
}
