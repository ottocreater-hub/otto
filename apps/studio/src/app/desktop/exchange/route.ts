import { NextResponse, type NextRequest } from "next/server";
import { getSiteUrl, getSupabaseConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Troca do código do login pelo navegador, chamada pelo processo principal do aplicativo. O site não tem chave de
 * administrador: repassa para a Edge Function `desktop-login` e grava a sessão nova nos cookies da janela do app.
 * Os tokens não passam por página, endereço nem log. Não há GET.
 */

const CODE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

function reply(status: number, body: object, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
}

const fail = (status: number, error: string) => reply(status, { error });

/**
 * Página de outro site não consegue mandar este cabeçalho sem preflight (que não é liberado). `Origin` e
 * `Sec-Fetch-Site` o app pode não mandar; quando vêm, têm de ser do próprio site.
 */
function isFromApp(request: NextRequest): boolean {
  if (request.headers.get("x-otto-desktop") !== "1") return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(getSiteUrl()).origin;
}

async function readBody(request: NextRequest): Promise<{ code: string; verifier: string } | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  try {
    const text = await request.text();
    if (text.length > 1024) return null;
    const body = JSON.parse(text) as { code?: unknown; code_verifier?: unknown } | null;
    const code = body?.code;
    const verifier = body?.code_verifier;
    if (typeof code !== "string" || !CODE.test(code)) return null;
    if (typeof verifier !== "string" || !VERIFIER.test(verifier)) return null;
    return { code, verifier };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (!isFromApp(request)) return fail(403, "forbidden");
  const body = await readBody(request);
  if (!body) return fail(400, "invalid_request");

  // IP do usuário para o limite de tentativas. Só o cabeçalho que a hospedagem garante (nunca o x-forwarded-for
  // escrito pelo cliente); sem a variável, a função conta só o IP de quem a chamou.
  const ipHeader = process.env.DINO_TRUSTED_IP_HEADER?.trim();
  const clientIp = ipHeader ? request.headers.get(ipHeader)?.trim() : undefined;

  const { url, publishableKey } = getSupabaseConfig();
  let session: { access_token?: string; refresh_token?: string; email?: string; error?: string };
  let status: number;
  let retryAfter: string | null;
  try {
    const response = await fetch(`${url}/functions/v1/desktop-login`, {
      method: "POST",
      headers: { apikey: publishableKey, "content-type": "application/json" },
      body: JSON.stringify({ code: body.code, code_verifier: body.verifier, client_ip: clientIp }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    status = response.status;
    retryAfter = response.headers.get("retry-after");
    session = (await response.json()) as typeof session;
  } catch {
    return fail(503, "unavailable");
  }

  if (status === 429) {
    return reply(429, { error: "rate_limited" }, { "Retry-After": retryAfter ?? "60" });
  }
  if (status === 400 && session.error === "invalid_code") return fail(400, "invalid_code");
  const { access_token, refresh_token, email } = session;
  if (status !== 200 || !access_token || !refresh_token) return fail(503, "unavailable");

  const supabase = await createClient();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) return fail(503, "unavailable");
  return reply(200, { ok: true, email });
}
