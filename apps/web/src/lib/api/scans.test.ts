import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFakeClient,
  fail,
  jsonRequest,
  ok,
  type FakeClientOptions,
} from "../../../tests/helpers/fake-client";
import { handleCancelScan, handleCreateScan, handleGetScan } from "./scans";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiJson = Record<string, any>;

const PROJECT_ID = "0b0c3f0e-3f4d-4c43-8f5a-0a7c3e3e0a01";
const SCAN_ID = "5d1f5f0e-3a8a-4c1e-9f0b-6a7c2d9e4b02";

function deps(options: FakeClientOptions = {}) {
  const fake = createFakeClient(options);
  return { fake, deps: { createClient: async () => fake.client } };
}

async function read(response: Response) {
  return (await response.json()) as ApiJson;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/scans", () => {
  it("sem sessão: 401 e nenhuma RPC", async () => {
    const { deps: d, fake } = deps({ user: null });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);

    expect(response.status).toBe(401);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it.each([["{x"], [{}], [{ project_id: "nao-e-uuid" }], [{ project_id: 5 }]])(
    "corpo inválido %j: 400 sem RPC",
    async (body) => {
      const { deps: d, fake } = deps();
      const response = await handleCreateScan(jsonRequest(body), d);

      expect(response.status).toBe(400);
      expect((await read(response)).error.code).toBe("invalid_request");
      expect(fake.rpc).not.toHaveBeenCalled();
    },
  );

  it("sucesso: 201 com scan_id vindo da RPC request_scan", async () => {
    const { deps: d, fake } = deps({ rpc: { request_scan: ok(SCAN_ID) } });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);

    expect(response.status).toBe(201);
    expect(await read(response)).toEqual({ scan_id: SCAN_ID });
    expect(fake.rpc).toHaveBeenCalledWith("request_scan", {
      p_project_id: PROJECT_ID,
      p_locale: "en",
    });
  });

  it("o idioma do scan vem do cookie dino_locale (só da allowlist), nunca do corpo", async () => {
    const { deps: d, fake } = deps({ rpc: { request_scan: ok(SCAN_ID) } });
    const request = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "dino_locale=pt-BR" },
      body: JSON.stringify({ project_id: PROJECT_ID, locale: "xx" }),
    });
    await handleCreateScan(request, d);
    expect(fake.rpc).toHaveBeenCalledWith("request_scan", {
      p_project_id: PROJECT_ID,
      p_locale: "pt-BR",
    });
  });

  it("cookie com idioma fora da lista cai no Accept-Language, depois em en", async () => {
    const { deps: d, fake } = deps({ rpc: { request_scan: ok(SCAN_ID) } });
    const request = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "dino_locale=fr",
        "accept-language": "es-AR,es;q=0.9",
      },
      body: JSON.stringify({ project_id: PROJECT_ID }),
    });
    await handleCreateScan(request, d);
    expect(fake.rpc).toHaveBeenCalledWith("request_scan", {
      p_project_id: PROJECT_ID,
      p_locale: "es",
    });
  });

  it("sem cookie, o país do cabeçalho confiável vem antes do Accept-Language (igual à UI)", async () => {
    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "x-country");
    const { deps: d, fake } = deps({ rpc: { request_scan: ok(SCAN_ID) } });
    const request = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-country": "BR",
        "accept-language": "en-US,en;q=0.9",
      },
      body: JSON.stringify({ project_id: PROJECT_ID }),
    });
    await handleCreateScan(request, d);
    expect(fake.rpc).toHaveBeenCalledWith("request_scan", {
      p_project_id: PROJECT_ID,
      p_locale: "pt-BR",
    });
  });

  it("cabeçalho de país só vale com DINO_TRUSTED_COUNTRY_HEADER definido", async () => {
    vi.stubEnv("DINO_TRUSTED_COUNTRY_HEADER", "");
    const { deps: d, fake } = deps({ rpc: { request_scan: ok(SCAN_ID) } });
    const request = new Request("http://localhost/api/scans", {
      method: "POST",
      headers: { "content-type": "application/json", "x-country": "BR" },
      body: JSON.stringify({ project_id: PROJECT_ID }),
    });
    await handleCreateScan(request, d);
    expect(fake.rpc).toHaveBeenCalledWith("request_scan", {
      p_project_id: PROJECT_ID,
      p_locale: "en",
    });
  });

  it("invalid_locale (22023) do banco vira 400 invalid_request", async () => {
    const { deps: d } = deps({ rpc: { request_scan: fail("invalid_locale", "22023") } });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);
    expect(response.status).toBe(400);
    expect((await read(response)).error.code).toBe("invalid_request");
  });

  it.each([
    ["scan_already_active", 409],
    ["daily_scan_limit", 429],
    ["project_not_found", 404],
    ["not_authenticated", 401],
  ])("RPC %s vira %i com código estável", async (message, status) => {
    const { deps: d } = deps({ rpc: { request_scan: fail(message, "P0001") } });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);
    const code =
      message === "project_not_found"
        ? "not_found"
        : message === "not_authenticated"
          ? "unauthenticated"
          : message;

    expect(response.status).toBe(status);
    expect(await read(response)).toEqual({ error: { code } });
  });

  it("usuário B pedindo scan de projeto do A: a RPC diz project_not_found → 404 (nunca 403)", async () => {
    const { deps: d } = deps({
      user: { id: "user-b" },
      rpc: { request_scan: fail("project_not_found", "P0002") },
    });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);
    expect(response.status).toBe(404);
  });

  it("erro desconhecido do Postgres: 500 genérico, sem vazar a mensagem", async () => {
    const { deps: d } = deps({
      rpc: { request_scan: fail('relation "scans" has SEGREDO-INTERNO', "XX000") },
    });
    const response = await handleCreateScan(jsonRequest({ project_id: PROJECT_ID }), d);
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(text).not.toContain("SEGREDO-INTERNO");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("SEGREDO-INTERNO");
  });
});

describe("POST /api/scans/[id]/cancel", () => {
  const request = () => new Request("http://localhost/api/scans/x/cancel", { method: "POST" });

  it("sem sessão: 401", async () => {
    const { deps: d, fake } = deps({ user: null });
    expect((await handleCancelScan(request(), d, SCAN_ID)).status).toBe(401);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("id que não é uuid: 404 sem tocar no banco", async () => {
    const { deps: d, fake } = deps();
    expect((await handleCancelScan(request(), d, "../etc/passwd")).status).toBe(404);
    expect(fake.from).not.toHaveBeenCalled();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("scan de outro usuário (RLS não devolve a linha): 404 e a RPC nem é chamada", async () => {
    const { deps: d, fake } = deps({ user: { id: "user-b" }, tables: { scans: ok(null) } });
    const response = await handleCancelScan(request(), d, SCAN_ID);

    expect(response.status).toBe(404);
    expect(await read(response)).toEqual({ error: { code: "not_found" } });
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("scan próprio já finalizado: 409 scan_not_cancellable (distinto de 404)", async () => {
    const { deps: d } = deps({
      tables: { scans: ok({ id: SCAN_ID }) },
      rpc: { cancel_scan: fail("scan_not_cancellable", "P0001") },
    });
    const response = await handleCancelScan(request(), d, SCAN_ID);

    expect(response.status).toBe(409);
    expect(await read(response)).toEqual({ error: { code: "scan_not_cancellable" } });
  });

  it("sucesso: chama cancel_scan com o id e devolve ok", async () => {
    const { deps: d, fake } = deps({
      tables: { scans: ok({ id: SCAN_ID }) },
      rpc: { cancel_scan: ok(null) },
    });
    const response = await handleCancelScan(request(), d, SCAN_ID);

    expect(response.status).toBe(200);
    expect(await read(response)).toEqual({ ok: true });
    expect(fake.rpc).toHaveBeenCalledWith("cancel_scan", { p_scan_id: SCAN_ID });
  });
});

describe("GET /api/scans/[id]", () => {
  const request = () => new Request("http://localhost/api/scans/x");

  it("sem sessão: 401", async () => {
    const { deps: d, fake } = deps({ user: null });
    expect((await handleGetScan(request(), d, SCAN_ID)).status).toBe(401);
    expect(fake.from).not.toHaveBeenCalled();
  });

  it("id inválido ou scan de outro usuário: 404 igual", async () => {
    const invalid = deps();
    expect((await handleGetScan(request(), invalid.deps, "abc")).status).toBe(404);
    expect(invalid.fake.from).not.toHaveBeenCalled();

    const foreign = deps({ user: { id: "user-b" }, tables: { scans: ok(null) } });
    const response = await handleGetScan(request(), foreign.deps, SCAN_ID);
    expect(response.status).toBe(404);
    expect(await read(response)).toEqual({ error: { code: "not_found" } });
  });

  it("devolve scan + test_cases + artifacts, sem campos internos", async () => {
    const row = {
      id: SCAN_ID,
      project_id: PROJECT_ID,
      status: "completed",
      target_url: "https://example.com/",
      test_cases: [{ id: "t1", name: "Initial load" }],
      scan_artifacts: [{ id: "a1", artifact_type: "screenshot" }],
    };
    const { deps: d, fake } = deps({ tables: { scans: ok(row) } });
    const response = await handleGetScan(request(), d, SCAN_ID);
    const json = await read(response);

    expect(response.status).toBe(200);
    expect(json.scan).toMatchObject({ id: SCAN_ID, status: "completed" });
    expect(json.scan.test_cases).toBeUndefined();
    expect(json.test_cases).toEqual(row.test_cases);
    expect(json.artifacts).toEqual(row.scan_artifacts);

    const select = fake.builders[0]?.calls.find(
      ([method]) => method === "select",
    )?.[1][0] as string;
    for (const internal of [
      "locked_by",
      "lease_expires_at",
      "attempts",
      "config",
      "storage_path",
      "user_id",
    ]) {
      expect(select).not.toContain(internal);
    }
  });

  it("erro do banco: 500 genérico", async () => {
    const { deps: d } = deps({ tables: { scans: fail("boom SEGREDO", "XX000") } });
    const response = await handleGetScan(request(), d, SCAN_ID);

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("SEGREDO");
  });
});
