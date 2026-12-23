import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const setSession = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { setSession } }),
}));
vi.mock("@/lib/env", () => ({
  getSiteUrl: () => "https://site.test",
  getSupabaseConfig: () => ({ url: "https://supabase.test", publishableKey: "publica" }),
}));

import * as route from "./route";

const code = "c".repeat(43);
const verifier = "v".repeat(43);
const upstream = vi.fn();

function answer(status: number, body: unknown, headers: Record<string, string> = {}) {
  upstream.mockResolvedValueOnce(new Response(JSON.stringify(body), { status, headers }));
}

function call(
  headers: Record<string, string> = {},
  body: unknown = { code, code_verifier: verifier },
) {
  return route.POST(
    new NextRequest("https://site.test/desktop/exchange", {
      method: "POST",
      headers: { "x-otto-desktop": "1", "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const tokens = { access_token: "acesso", refresh_token: "renovacao", email: "ana@example.test" };

beforeEach(() => {
  vi.clearAllMocks();
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
  vi.unstubAllEnvs();
  setSession.mockResolvedValue({ error: null });
});

describe("POST /desktop/exchange", () => {
  it("só existe POST", () => {
    expect(Object.keys(route)).toEqual(["POST"]);
  });

  it("grava a sessão e responde só com o e-mail", async () => {
    answer(200, tokens);
    const response = await call();
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ ok: true, email: "ana@example.test" });
    expect(text).not.toContain("acesso");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(setSession).toHaveBeenCalledWith({
      access_token: "acesso",
      refresh_token: "renovacao",
    });
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe("https://supabase.test/functions/v1/desktop-login");
    expect(init.headers).toEqual({ apikey: "publica", "content-type": "application/json" });
  });

  it("repassa o IP só do cabeçalho confiável, nunca do x-forwarded-for", async () => {
    answer(200, tokens);
    await call({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "203.0.113.5" });
    expect(JSON.parse(upstream.mock.calls[0]![1].body)).not.toHaveProperty("client_ip");

    vi.stubEnv("DINO_TRUSTED_IP_HEADER", "x-real-ip");
    answer(200, tokens);
    await call({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "203.0.113.5" });
    expect(JSON.parse(upstream.mock.calls[1]![1].body).client_ip).toBe("203.0.113.5");
  });

  it.each([
    ["sem o cabeçalho", { "x-otto-desktop": "" }],
    ["de outro site", { origin: "https://outro.test" }],
    ["com Origin null", { origin: "null" }],
    ["marcado como cross-site", { "sec-fetch-site": "cross-site" }],
    ["marcado como same-site", { "sec-fetch-site": "same-site" }],
  ])("recusa pedido %s", async (_name, headers) => {
    const response = await call(headers as Record<string, string>);
    expect(response.status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
    expect(setSession).not.toHaveBeenCalled();
  });

  it("aceita Origin do próprio site e Sec-Fetch-Site none", async () => {
    answer(200, tokens);
    expect((await call({ origin: "https://site.test", "sec-fetch-site": "none" })).status).toBe(
      200,
    );
  });

  it.each([
    ["texto", {}, "{"],
    ["sem verificador", {}, { code }],
    ["código curto", {}, { code: "x", code_verifier: verifier }],
    ["formulário", { "content-type": "application/x-www-form-urlencoded" }, "code=a"],
  ])("recusa corpo inválido (%s)", async (_name, headers, body) => {
    const response = await call(headers as Record<string, string>, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request" });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("traduz as respostas da função", async () => {
    answer(400, { error: "invalid_code" });
    let response = await call();
    expect([response.status, await response.json()]).toEqual([400, { error: "invalid_code" }]);

    answer(429, { error: "rate_limited" }, { "retry-after": "90" });
    response = await call();
    expect([response.status, response.headers.get("retry-after")]).toEqual([429, "90"]);

    // Função não publicada, com defeito ou fora do ar.
    for (const [status, body] of [
      [404, {}],
      [500, {}],
      [200, {}],
    ] as const) {
      answer(status, body);
      response = await call();
      expect([response.status, await response.json()]).toEqual([503, { error: "unavailable" }]);
    }
    upstream.mockRejectedValueOnce(new Error("rede"));
    expect((await call()).status).toBe(503);
    expect(setSession).not.toHaveBeenCalled();
  });

  it("responde 503 quando a sessão não grava", async () => {
    answer(200, tokens);
    setSession.mockResolvedValueOnce({ error: { status: 500 } });
    expect((await call()).status).toBe(503);
  });
});
