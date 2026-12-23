/** A Edge Function `desktop-login` (supabase/functions) com o Supabase simulado. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle, readEnv, type Env } from "../../../../../supabase/functions/desktop-login/handler";

const env: Env = {
  url: "http://supabase.test",
  adminKey: "chave-admin-de-teste",
  publicKey: "chave-publica-de-teste",
  ipHeader: "cf-connecting-ip",
};

const session = {
  access_token: "acesso",
  refresh_token: "renovacao",
  user: { id: "u1" },
};
const redeemed = { status: "ok", user_id: "u1", email: "ana@example.test" };

type Step = [status: number, body: unknown];
function upstream(...steps: Step[]) {
  return vi.fn<typeof fetch>(async () => {
    const [status, body] = steps.shift() ?? [500, {}];
    return new Response(JSON.stringify(body), { status });
  });
}

function call(body: unknown, headers: Record<string, string> = {}, method = "POST") {
  return new Request("http://fn.test/desktop-login", {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

const good = { code: "codigo-secreto", code_verifier: "verificador-secreto" };

let logged: string[];
beforeEach(() => {
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args.join(" ")));
});

describe("desktop-login (Edge Function)", () => {
  it("troca o código, cria a sessão e não devolve o token_hash", async () => {
    const fetch = upstream(
      [200, redeemed],
      [200, { hashed_token: "hash-do-link" }],
      [200, session],
      [200, true],
    );
    const response = await handle(
      call({ ...good, client_ip: "203.0.113.5" }, { "cf-connecting-ip": "10.0.0.1" }),
      env,
      fetch,
    );
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({
      access_token: "acesso",
      refresh_token: "renovacao",
      email: "ana@example.test",
    });
    expect(text).not.toContain("hash-do-link");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toEqual({
      p_code: good.code,
      p_verifier: good.code_verifier,
      p_platform_ip: "10.0.0.1",
      p_client_ip: "203.0.113.5",
    });
    // A chave de administrador só vai nos dois RPCs e no generate_link; a verificação usa a chave pública.
    const keys = fetch.mock.calls.map(([url, init]) => [
      new URL(String(url)).pathname,
      (init?.headers as Record<string, string>).apikey,
    ]);
    expect(keys).toEqual([
      ["/rest/v1/rpc/redeem_desktop_login_code", env.adminKey],
      ["/auth/v1/admin/generate_link", env.adminKey],
      ["/auth/v1/verify", env.publicKey],
      ["/rest/v1/rpc/confirm_desktop_login_code", env.adminKey],
    ]);
  });

  it("não cria sessão quando o banco recusa o código", async () => {
    const fetch = upstream([200, { status: "invalid_code" }]);
    const response = await handle(call(good), env, fetch);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_code" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("repassa o limite de tentativas", async () => {
    const fetch = upstream([200, { status: "rate_limited", retry_after: 120 }]);
    const response = await handle(call(good), env, fetch);
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("120");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("recusa sessão de outra conta", async () => {
    const fetch = upstream(
      [200, redeemed],
      [200, { hashed_token: "h" }],
      [200, { ...session, user: { id: "outra" } }],
    );
    const response = await handle(call(good), env, fetch);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("acesso");
  });

  it("tenta de novo uma vez quando outra troca da mesma conta sobrescreveu o link", async () => {
    const fetch = upstream(
      [200, redeemed],
      [200, { hashed_token: "h1" }],
      [403, {}],
      [200, { hashed_token: "h2" }],
      [200, session],
      [200, true],
    );
    expect((await handle(call(good), env, fetch)).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  describe("senha trocada entre o consumo do código e o nascimento da sessão", () => {
    /**
     * Supabase simulado com estado: a troca de senha acontece quando a sessão está nascendo (no `verify`), depois de o
     * código já ter sido consumido. O RPC de conferência responde pelo estado do momento em que é chamado.
     */
    function racing({ logoutWorks = true, confirmStatus = 200 } = {}) {
      let passwordChanged = false;
      let sessionAlive = false;
      const paths: string[] = [];
      const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
        const url = new URL(String(input));
        paths.push(url.pathname + url.search);
        const reply = (status: number, body: unknown) =>
          new Response(JSON.stringify(body), { status });
        switch (url.pathname) {
          case "/rest/v1/rpc/redeem_desktop_login_code":
            return reply(200, redeemed);
          case "/auth/v1/admin/generate_link":
            return reply(200, { hashed_token: "h" });
          case "/auth/v1/verify":
            passwordChanged = true;
            sessionAlive = true;
            return reply(200, session);
          case "/rest/v1/rpc/confirm_desktop_login_code":
            return reply(confirmStatus, !passwordChanged);
          case "/auth/v1/logout":
            expect((init?.headers as Record<string, string>).authorization).toBe("Bearer acesso");
            if (!logoutWorks) return reply(500, {});
            sessionAlive = false;
            return new Response(null, { status: 204 });
          case "/auth/v1/user":
            return sessionAlive ? reply(200, session.user) : reply(403, {});
          default:
            return reply(500, {});
        }
      });
      return { fetch, paths, alive: () => sessionAlive };
    }

    async function outcome(fake: ReturnType<typeof racing>) {
      const response = await handle(call(good), env, fake.fetch);
      const text = await response.text();
      expect(text).not.toContain("acesso");
      expect(text).not.toContain("renovacao");
      return [response.status, (JSON.parse(text) as { error: string }).error];
    }

    it("encerra só a sessão nova, confere e responde invalid_code", async () => {
      const fake = racing();
      expect(await outcome(fake)).toEqual([400, "invalid_code"]);
      expect(fake.alive()).toBe(false);
      expect(fake.paths.slice(-3)).toEqual([
        "/rest/v1/rpc/confirm_desktop_login_code",
        "/auth/v1/logout?scope=local",
        "/auth/v1/user",
      ]);
    });

    it("não devolve os tokens quando o encerramento falha", async () => {
      const fake = racing({ logoutWorks: false });
      expect(await outcome(fake)).toEqual([503, "unavailable"]);
      expect(fake.alive()).toBe(true);
      expect(logged.join("\n")).toContain("revoke");
      expect(logged.join("\n")).not.toContain("acesso");
    });

    it("encerra a sessão quando a própria conferência falha", async () => {
      const fake = racing({ confirmStatus: 500 });
      expect(await outcome(fake)).toEqual([503, "unavailable"]);
      expect(fake.alive()).toBe(false);
    });
  });

  it("responde 503 quando o Supabase falha, sem escrever segredo no log", async () => {
    for (const steps of [
      [[500, {}]],
      [
        [200, redeemed],
        [500, {}],
      ],
      [
        [200, redeemed],
        [200, { hashed_token: "hash-do-link" }],
        [500, {}],
      ],
    ] as Step[][]) {
      expect((await handle(call(good), env, upstream(...steps))).status).toBe(503);
    }
    expect(logged).toHaveLength(3);
    for (const secret of [good.code, good.code_verifier, "hash-do-link", "ana@", env.adminKey]) {
      expect(logged.join("\n")).not.toContain(secret);
    }
  });

  it("recusa outro método, corpo que não é JSON e corpo grande, sem tocar no banco", async () => {
    const fetch = upstream();
    const requests = [
      [call(good, {}, "GET"), 405],
      [call(good, { "content-type": "text/plain" }), 400],
      [call("{"), 400],
      [call("null"), 400],
      [call({ code: 1 }), 400],
      [call({ ...good, extra: "x".repeat(2000) }), 400],
    ] as const;
    for (const [request, status] of requests) {
      expect((await handle(request, env, fetch)).status).toBe(status);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("lê as chaves novas e, na falta delas, as antigas", () => {
    const vars: Record<string, string> = {
      SUPABASE_URL: "http://kong",
      SUPABASE_SERVICE_ROLE_KEY: "antiga",
      SUPABASE_ANON_KEY: "anon",
    };
    expect(readEnv((name) => vars[name])).toEqual({
      url: "http://kong",
      adminKey: "antiga",
      publicKey: "anon",
      ipHeader: "cf-connecting-ip",
    });
    vars.SUPABASE_SECRET_KEYS = '{"default":"nova"}';
    vars.SUPABASE_PUBLISHABLE_KEYS = "quebrado";
    expect(readEnv((name) => vars[name])).toMatchObject({ adminKey: "nova", publicKey: "anon" });
  });
});
