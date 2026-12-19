import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResolveAndCheckResult } from "@dino/shared/server";
import { createFakeClient, fail, jsonRequest, ok } from "../../../tests/helpers/fake-client";
import { handleCreateProject, type CreateProjectDeps } from "./projects";
import { createRateLimiter, type RateLimiter } from "./rate-limit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiJson = Record<string, any>;

const validBody = { name: "My app", url: "https://example.com", authorization: true };

function setup(
  options: {
    user?: { id: string } | null;
    limiter?: RateLimiter;
    dns?: ResolveAndCheckResult;
    insert?: ReturnType<typeof ok>;
  } = {},
) {
  const events: string[] = [];
  const fake = createFakeClient({
    user: options.user,
    events,
    tables: {
      projects:
        options.insert ??
        ok({ id: "p1", name: "My app", base_url: "https://example.com/", created_at: "now" }),
    },
  });
  const limiter: RateLimiter = options.limiter ?? {
    check: vi.fn(() => {
      events.push("limiter");
      return { ok: true } as const;
    }),
  };
  const resolveAndCheck = vi.fn(async (host: string) => {
    void host;
    events.push("dns");
    const fallback: ResolveAndCheckResult = { ok: true, addresses: ["93.184.216.34"] };
    return options.dns ?? fallback;
  });
  const deps: CreateProjectDeps = {
    createClient: async () => fake.client,
    limiter,
    resolveAndCheck,
  };
  return { fake, deps, resolveAndCheck, limiter, events };
}

async function call(deps: CreateProjectDeps, body: unknown = validBody, init?: RequestInit) {
  const response = await handleCreateProject(jsonRequest(body, init), deps);
  return { response, json: (await response.json()) as ApiJson };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/projects: ordem sessão → rate limit → URL → DNS → insert", () => {
  it("sem sessão: 401, e não consome limite, não lê o corpo, não chama DNS nem o banco", async () => {
    const { deps, fake, resolveAndCheck, limiter } = setup({ user: null });
    const { response, json } = await call(deps);

    expect(response.status).toBe(401);
    expect(json).toEqual({ error: { code: "unauthenticated" } });
    expect(resolveAndCheck).not.toHaveBeenCalled();
    expect(limiter.check).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("acima do limite: 429 com Retry-After, sem DNS e sem insert", async () => {
    const { deps, fake, resolveAndCheck } = setup({
      limiter: { check: () => ({ ok: false, retryAfterSeconds: 42 }) },
    });
    const { response, json } = await call(deps);

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    expect(json).toEqual({ error: { code: "rate_limited", retry_after_seconds: 42 } });
    expect(resolveAndCheck).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("com o limiter real: a 11ª tentativa em 1 minuto leva 429 e o DNS foi chamado só 10 vezes", async () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({ limit: 10, windowMs: 60_000, now: () => now });
    const { deps, resolveAndCheck } = setup({ limiter });

    for (let i = 0; i < 10; i++) expect((await call(deps)).response.status).toBe(201);
    const blocked = await call(deps);
    expect(blocked.response.status).toBe(429);
    expect(resolveAndCheck).toHaveBeenCalledTimes(10);

    now += 61_000;
    expect((await call(deps)).response.status).toBe(201);
  });

  it("tentativas recusadas (URL ruim) também contam no limite", async () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });
    const { deps, resolveAndCheck } = setup({ limiter });
    const bad = { ...validBody, url: "http://localhost" };

    expect((await call(deps, bad)).response.status).toBe(422);
    expect((await call(deps, bad)).response.status).toBe(422);
    expect((await call(deps, bad)).response.status).toBe(429);
    expect(resolveAndCheck).not.toHaveBeenCalled();
  });

  it("ordem exata das chamadas no caminho feliz", async () => {
    const { deps, events } = setup();
    const { response } = await call(deps);

    expect(response.status).toBe(201);
    expect(events).toEqual(["getUser", "limiter", "dns", "from:projects"]);
  });

  it.each([
    ["JSON inválido", "{nope"],
    ["corpo não é objeto", "[]"],
    ["corpo gigante", JSON.stringify({ ...validBody, name: "x".repeat(20_000) })],
  ])("corpo inválido (%s): 400 sem DNS", async (_label, body) => {
    const { deps, resolveAndCheck } = setup();
    const { response, json } = await call(deps, body);

    expect(response.status).toBe(400);
    expect(json.error.code).toBe("invalid_request");
    expect(resolveAndCheck).not.toHaveBeenCalled();
  });

  it("campos inválidos: 400 listando só os nomes dos campos, sem DNS", async () => {
    const { deps, resolveAndCheck } = setup();
    const { response, json } = await call(deps, { name: "  ", url: 5, authorization: "yes" });

    expect(response.status).toBe(400);
    expect(json).toEqual({
      error: {
        code: "invalid_request",
        fields: expect.arrayContaining(["name", "url", "authorization"]),
      },
    });
    expect(resolveAndCheck).not.toHaveBeenCalled();
  });

  it("checkbox false ou ausente: authorization_required, sem DNS e sem insert", async () => {
    const { deps, fake, resolveAndCheck } = setup();
    const { response, json } = await call(deps, { ...validBody, authorization: false });

    expect(response.status).toBe(422);
    expect(json).toEqual({ error: { code: "authorization_required" } });
    expect(resolveAndCheck).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();

    const missing = await call(deps, { name: "x", url: "https://example.com" });
    expect(missing.response.status).toBe(422);
    expect(missing.json).toEqual({ error: { code: "authorization_required" } });
    expect(resolveAndCheck).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();
  });

  it.each([
    ["http://localhost", "target_blocked", "hostname_blocked"],
    ["https://127.0.0.1", "target_blocked", "ip_literal_not_allowed"],
    ["https://[::1]", "target_blocked", "ip_literal_not_allowed"],
    ["https://169.254.169.254/latest", "target_blocked", "ip_literal_not_allowed"],
    ["https://app.internal", "target_blocked", "hostname_blocked"],
    ["https://user:pass@example.com", "invalid_url", "userinfo_not_allowed"],
    ["https://example.com:8443", "invalid_url", "port_not_allowed"],
    ["ftp://example.com", "invalid_url", "scheme_not_allowed"],
    ["javascript:alert(1)", "invalid_url", "scheme_not_allowed"],
    ["example.com", "invalid_url", "invalid_url"],
    ["", "invalid_url", "invalid_url"],
  ])("URL %j é recusada antes do DNS: %s / %s", async (url, code, reason) => {
    const { deps, fake, resolveAndCheck } = setup();
    const { response, json } = await call(deps, { ...validBody, url });

    expect(response.status).toBe(422);
    expect(json).toEqual({ error: { code, reason } });
    expect(resolveAndCheck).not.toHaveBeenCalled();
    expect(fake.from).not.toHaveBeenCalled();
  });

  it.each([
    ["blocked_ip", "target_blocked"],
    ["dns_failed", "invalid_url"],
    ["dns_timeout", "invalid_url"],
    ["no_addresses", "invalid_url"],
  ] as const)("DNS %s vira %s, sem insert e sem detalhe de IP", async (reason, code) => {
    const { deps, fake } = setup({ dns: { ok: false, reason } });
    const { response, json } = await call(deps);

    expect(response.status).toBe(422);
    expect(json).toEqual({ error: { code, reason } });
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("nenhum IP resolvido aparece na resposta, nem quando o resolver devolve endereços internos", async () => {
    // Um resolver mal-comportado que devolva `addresses` junto com ok:false não pode vazar para o cliente.
    const leaky = {
      ok: false,
      reason: "blocked_ip",
      addresses: ["10.1.2.3"],
    } as unknown as ResolveAndCheckResult;
    const { deps } = setup({ dns: leaky });
    const { json } = await call(deps);
    expect(JSON.stringify(json)).not.toContain("10.1.2.3");
  });

  it("caminho feliz: insert com a sessão do usuário, URL normalizada e declaração v1", async () => {
    const { deps, fake, resolveAndCheck } = setup();
    const { response, json } = await call(deps, {
      name: "  My app  ",
      url: "  https://Example.com.#frag ",
      authorization: true,
    });

    expect(response.status).toBe(201);
    expect(json.project).toMatchObject({ id: "p1" });
    expect(resolveAndCheck).toHaveBeenCalledWith("example.com");

    const insert = fake.builders[0]?.calls.find(([method]) => method === "insert");
    expect(insert?.[1][0]).toEqual({
      name: "My app",
      base_url: "https://example.com/",
      authorization_statement_version: "v1",
      authorization_locale: "en",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("grava o idioma em que a declaração foi lida (allowlist)", async () => {
    const { deps, fake } = setup();
    const { response } = await call(deps, { ...validBody, authorization_locale: "pt-BR" });

    expect(response.status).toBe(201);
    const insert = fake.builders[0]?.calls.find(([method]) => method === "insert");
    expect((insert?.[1][0] as Record<string, unknown>).authorization_locale).toBe("pt-BR");
  });

  it("sem authorization_locale no corpo: usa o idioma da requisição (cookie, depois país, depois Accept-Language)", async () => {
    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "x-country");
    const cases: [Record<string, string>, string][] = [
      [{ cookie: "dino_locale=es", "x-country": "BR" }, "es"],
      [{ "x-country": "BR", "accept-language": "en-US" }, "pt-BR"],
      [{ "x-country": "AR" }, "es"],
      [{ "accept-language": "pt-BR,pt;q=0.9" }, "pt-BR"],
      [{ cookie: "dino_locale=fr" }, "en"],
    ];
    for (const [headers, expected] of cases) {
      const { deps, fake } = setup();
      const { response } = await call(deps, validBody, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(validBody),
      });
      expect(response.status).toBe(201);
      const insert = fake.builders[0]?.calls.find(([method]) => method === "insert");
      expect((insert?.[1][0] as Record<string, unknown>).authorization_locale).toBe(expected);
    }
  });

  it("idioma fora da lista: 400 invalid_request, sem insert", async () => {
    const { deps, fake } = setup();
    const { response, json } = await call(deps, { ...validBody, authorization_locale: "fr" });

    expect(response.status).toBe(400);
    expect(json.error.code).toBe("invalid_request");
    expect(fake.builders[0]?.calls.find(([method]) => method === "insert")).toBeUndefined();
  });

  it("o corpo não consegue escolher user_id nem a versão da declaração", async () => {
    const { deps, fake } = setup();
    await call(deps, { ...validBody, user_id: "outro", authorization_statement_version: "v9" });

    const insert = fake.builders[0]?.calls.find(([method]) => method === "insert");
    expect(Object.keys(insert?.[1][0] as object).sort()).toEqual([
      "authorization_locale",
      "authorization_statement_version",
      "base_url",
      "name",
    ]);
    expect((insert?.[1][0] as Record<string, unknown>).authorization_statement_version).toBe("v1");
  });

  it("erro do banco: código estável, sem mensagem do Postgres nem URL no log", async () => {
    const secretUrl = "https://example.com/private-path?token=SEGREDO";
    const { deps } = setup({
      insert: fail('new row for relation "projects" violates SECRET', "XX000"),
    });
    const { response, json } = await call(deps, { ...validBody, url: secretUrl });

    expect(response.status).toBe(500);
    expect(json).toEqual({ error: { code: "internal_error" } });
    expect(JSON.stringify(json)).not.toContain("SECRET");
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain("SEGREDO");
    expect(logged).not.toContain("private-path");
    expect(logged).toContain("XX000");
  });

  it("CHECK do banco recusa o que a camada 1 aceitou: invalid_url, não 500", async () => {
    const { deps } = setup({ insert: fail("check violation", "23514") });
    const { response, json } = await call(deps);

    expect(response.status).toBe(422);
    expect(json).toEqual({ error: { code: "invalid_url", reason: "invalid_url" } });
  });
});
