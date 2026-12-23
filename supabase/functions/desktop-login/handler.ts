// Troca o código de uso único do login do aplicativo por uma sessão NOVA. É a ÚNICA função com a chave de
// administrador, e usa essa chave só para três coisas: consumir o código (RPC), gerar o link que vira a sessão e
// conferir o código depois que a sessão nasceu (RPC).
// O `token_hash` do link não sai daqui nem vai para log: com ele daria para trocar a senha da conta.
// Sem imports: roda no Deno (index.ts) e nos testes do studio (vitest).

export interface Env {
  url: string;
  adminKey: string;
  publicKey: string;
  /** Cabeçalho em que a plataforma informa o IP de quem chamou a função (não pode ser um que o cliente escreva). */
  ipHeader: string;
}

export function readEnv(get: (name: string) => string | undefined): Env {
  const named = (name: string): string | undefined => {
    try {
      const value: unknown = (JSON.parse(get(name) ?? "{}") as Record<string, unknown>).default;
      return typeof value === "string" ? value : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    url: get("SUPABASE_URL") ?? "",
    adminKey: named("SUPABASE_SECRET_KEYS") ?? get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    publicKey: named("SUPABASE_PUBLISHABLE_KEYS") ?? get("SUPABASE_ANON_KEY") ?? "",
    ipHeader: get("OTTO_TRUSTED_IP_HEADER") ?? "cf-connecting-ip",
  };
}

const IP = /^[0-9a-fA-F.:]{2,45}$/;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

const fail = (status: number, error: string) => json(status, { error });

export async function handle(
  request: Request,
  env: Env,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== "POST") return fail(405, "invalid_request");
  // Exigir JSON obriga o navegador a fazer preflight; não há CORS liberado aqui.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return fail(400, "invalid_request");
  }
  if (!env.url || !env.adminKey || !env.publicKey) return unavailable("config");

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 1024) return fail(400, "invalid_request");
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return fail(400, "invalid_request");
  }
  const { code, code_verifier: verifier, client_ip: clientIp } = body ?? {};
  if (typeof code !== "string" || typeof verifier !== "string") {
    return fail(400, "invalid_request");
  }

  const call = async (path: string, key: string, payload: unknown) => {
    const response = await fetchImpl(`${env.url}${path}`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { status: response.status, data: null };
    return { status: response.status, data: (await response.json()) as Record<string, unknown> };
  };

  // Encerra só a sessão recém-criada e confere no Auth que ela deixou de valer.
  const endSession = async (accessToken: string): Promise<boolean> => {
    const headers = { apikey: env.publicKey, authorization: `Bearer ${accessToken}` };
    try {
      await fetchImpl(`${env.url}/auth/v1/logout?scope=local`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      const check = await fetchImpl(`${env.url}/auth/v1/user`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      return check.status === 401 || check.status === 403;
    } catch {
      return false;
    }
  };

  try {
    const platformIp = request.headers.get(env.ipHeader)?.trim();
    const redeemed = await call("/rest/v1/rpc/redeem_desktop_login_code", env.adminKey, {
      p_code: code,
      p_verifier: verifier,
      p_platform_ip: platformIp && IP.test(platformIp) ? platformIp : null,
      p_client_ip: typeof clientIp === "string" && IP.test(clientIp) ? clientIp : null,
    });
    const result = redeemed.data;
    if (!result) return unavailable("redeem", redeemed.status);
    if (result.status === "rate_limited") {
      return json(429, { error: "rate_limited" }, { "retry-after": String(result.retry_after) });
    }
    if (result.status !== "ok") return fail(400, "invalid_code");

    // Duas trocas da mesma conta no mesmo instante disputam o único token pendente do Auth: tenta mais uma vez.
    for (let attempt = 0; attempt < 2; attempt++) {
      const link = await call("/auth/v1/admin/generate_link", env.adminKey, {
        type: "magiclink",
        email: result.email,
      });
      const tokenHash = link.data?.hashed_token;
      if (typeof tokenHash !== "string") return unavailable("link", link.status);

      const verified = await call("/auth/v1/verify", env.publicKey, {
        type: "email",
        token_hash: tokenHash,
      });
      const session = verified.data;
      if (!session) {
        if (attempt === 0 && verified.status === 403) continue;
        return unavailable("verify", verified.status);
      }
      const user = session.user as { id?: unknown } | undefined;
      // A sessão tem de ser da mesma conta do código (o e-mail pode ter mudado de dono no meio do caminho).
      if (user?.id !== result.user_id) return unavailable("account");
      if (typeof session.access_token !== "string" || typeof session.refresh_token !== "string") {
        return unavailable("session");
      }
      // A senha pode ter sido trocada, ou a sessão que autorizou encerrada, depois do consumo do código: nesse caso a
      // sessão nova não pode sobreviver. Sem um `true` do banco, ela é encerrada e os tokens não saem daqui.
      const confirmed = await call("/rest/v1/rpc/confirm_desktop_login_code", env.adminKey, {
        p_code: code,
      }).catch(() => null);
      const answer: unknown = confirmed?.data;
      if (answer !== true) {
        if (!(await endSession(session.access_token))) return unavailable("revoke");
        if (answer === false) return fail(400, "invalid_code");
        return unavailable("confirm", confirmed?.status);
      }
      return json(200, {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        email: result.email,
      });
    }
    return unavailable("verify");
  } catch {
    return unavailable("network");
  }
}

/** Só a etapa e o status: nada de código, verificador, e-mail, token ou chave em log. */
function unavailable(stage: string, status?: number): Response {
  console.error(`desktop-login: falha em ${stage}${status ? ` (${status})` : ""}`);
  return fail(503, "unavailable");
}
