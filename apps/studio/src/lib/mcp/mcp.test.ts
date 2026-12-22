import { afterEach, describe, expect, it, vi } from "vitest";
import { MCP_MAX_BODY_BYTES } from "@dino/shared";
import { bearerToken } from "./auth";
import { classifyRpcError, fieldFromDetail } from "./errors";
import {
  findNulPath,
  handleBulkCreate,
  handleCreateCard,
  handleListCards,
  handleUpdateCard,
  handleWhoami,
  localToday,
  type McpDeps,
} from "./handlers";
import { mcpMethodNotAllowed } from "./response";

const TOKEN = `dino_${"ab12".repeat(16)}`;
const ID = "11111111-2222-4333-8444-555555555555";
const BASE = "http://localhost:3000/api/mcp";

type Call = { fn: string; args: Record<string, unknown> };
function fakeDeps(
  result: {
    data?: unknown;
    error?: { code?: string; message?: string; details?: string } | null;
  } = {},
) {
  const calls: Call[] = [];
  const deps: McpDeps = {
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      return { data: result.data ?? null, error: result.error ?? null };
    },
    today: () => "2027-01-11",
  };
  return { deps, calls };
}

function req(path: string, init: RequestInit & { token?: string | null } = {}) {
  const { token = TOKEN, headers, ...rest } = init;
  const h = new Headers(headers);
  if (token) h.set("authorization", `Bearer ${token}`);
  return new Request(`${BASE}${path}`, { ...rest, headers: h });
}
const json = (body: unknown) => JSON.stringify(body);
const post = (path: string, body: unknown, token: string | null = TOKEN) =>
  req(path, {
    method: "POST",
    body: json(body),
    headers: { "content-type": "application/json" },
    token,
  });

afterEach(() => vi.restoreAllMocks());

describe("bearerToken", () => {
  it("aceita só Bearer com dino_ + 64 hex", () => {
    expect(bearerToken(req("/x"))).toBe(TOKEN);
    expect(bearerToken(new Request(BASE, { headers: { authorization: `bearer ${TOKEN}` } }))).toBe(
      TOKEN,
    );
  });
  it.each([
    ["sem cabeçalho", null],
    ["Basic", `Basic ${TOKEN}`],
    ["sem esquema", TOKEN],
    ["token curto", "Bearer dino_abc"],
    ["dois espaços", `Bearer  ${TOKEN}`],
    ["token extra", `Bearer ${TOKEN} x`],
  ])("recusa %s", (_n, header) => {
    const headers = new Headers();
    if (header) headers.set("authorization", header);
    expect(bearerToken(new Request(BASE, { headers }))).toBeNull();
  });
  it("ignora cookie de sessão", () => {
    expect(
      bearerToken(new Request(BASE, { headers: { cookie: "sb-x-auth-token=abc" } })),
    ).toBeNull();
  });
});

describe("autenticação das rotas: 401 sem chamar o banco", () => {
  const cases: [string, () => Promise<Response>][] = [];
  const { deps, calls } = fakeDeps();
  cases.push(["whoami", () => handleWhoami(req("/whoami", { token: null }), deps)]);
  cases.push(["list", () => handleListCards(req("/cards", { token: null }), deps)]);
  cases.push([
    "create",
    () => handleCreateCard(post("/cards", { title: "t", platform: "x" }, null), deps),
  ]);
  cases.push(["bulk", () => handleBulkCreate(post("/cards/bulk", { cards: [] }, null), deps)]);
  cases.push([
    "patch",
    () =>
      handleUpdateCard(req(`/cards/${ID}`, { method: "PATCH", body: "{}", token: null }), deps, ID),
  ]);
  cases.push(["token malformado", () => handleWhoami(req("/whoami", { token: "dino_abc" }), deps)]);
  it.each(cases)("%s", async (_n, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect((await res.json()).error.code).toBe("invalid_token");
    expect(calls).toHaveLength(0);
  });
});

describe("cabeçalhos", () => {
  it("no-store e nenhum Access-Control-*", async () => {
    const { deps } = fakeDeps({ data: { ok: true, cards: 2 } });
    const res = await handleWhoami(req("/whoami"), deps);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect([...res.headers.keys()].filter((k) => k.startsWith("access-control"))).toEqual([]);
  });
  it("405 com Allow e corpo de erro estável", async () => {
    const res = mcpMethodNotAllowed("GET").POST();
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
    expect((await res.json()).error.code).toBe("method_not_allowed");
  });
});

describe("GET /whoami", () => {
  it("devolve ok, cards e today", async () => {
    const { deps, calls } = fakeDeps({ data: { ok: true, cards: 7 } });
    const res = await handleWhoami(req("/whoami"), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, cards: 7, today: "2027-01-11" });
    expect(calls).toEqual([{ fn: "mcp_whoami", args: { p_token: TOKEN } }]);
  });
  it.each([
    ["2027-01-06T02:30:00Z", "2027-01-05"], // 23:30 em São Paulo, já dia 6 em UTC
    ["2027-01-06T02:59:59Z", "2027-01-05"],
    ["2027-01-06T03:00:00Z", "2027-01-06"], // meia-noite em São Paulo
    ["2027-01-01T01:00:00Z", "2026-12-31"], // vira o ano
  ])("localToday: %s é %s em America/Sao_Paulo", (instant, day) => {
    expect(localToday(new Date(instant))).toBe(day);
  });
});

describe("GET /cards", () => {
  it("repassa os filtros ao RPC", async () => {
    const { deps, calls } = fakeDeps({ data: [{ id: ID }] });
    const res = await handleListCards(
      req("/cards?status=script&platform=x&from=2027-01-01&to=2027-01-31&limit=20"),
      deps,
    );
    expect(await res.json()).toEqual({ cards: [{ id: ID }] });
    expect(calls[0]).toEqual({
      fn: "mcp_list_cards",
      args: {
        p_token: TOKEN,
        p_status: "script",
        p_platform: "x",
        p_from: "2027-01-01",
        p_to: "2027-01-31",
        p_limit: 20,
      },
    });
  });
  it("sem filtros manda só o token", async () => {
    const { deps, calls } = fakeDeps({ data: [] });
    await handleListCards(req("/cards"), deps);
    expect(calls[0]?.args).toEqual({ p_token: TOKEN });
  });
  it.each([
    ["status=foo", "status"],
    ["platform=orkut", "platform"],
    ["from=2027-02-30", "from"],
    ["to=ontem", "to"],
    ["limit=0", "limit"],
    ["limit=201", "limit"],
    ["limit=abc", "limit"],
    ["status=idea&status=script", "status"],
    ["user_id=x", "user_id"],
  ])("recusa %s com 400 invalid_filter", async (query, field) => {
    const { deps, calls } = fakeDeps();
    const res = await handleListCards(req(`/cards?${query}`), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_filter", field } });
    expect(calls).toHaveLength(0);
  });
});

describe("POST /cards", () => {
  it("cria um lote de 1 e devolve { card }", async () => {
    const card = { id: ID, title: "t" };
    const { deps, calls } = fakeDeps({ data: [card] });
    const res = await handleCreateCard(post("/cards", { title: "t", platform: "x" }), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ card });
    expect(calls[0]).toEqual({
      fn: "mcp_create_cards",
      args: { p_token: TOKEN, p_cards: [{ title: "t", platform: "x" }] },
    });
  });
  it("corpo que não é objeto: 400 invalid_card", async () => {
    const { deps, calls } = fakeDeps();
    for (const body of [[1], "texto", null, 3]) {
      const res = await handleCreateCard(post("/cards", body), deps);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("invalid_card");
    }
    expect(calls).toHaveLength(0);
  });
  it("campo do erro vem sem o prefixo interno do banco", async () => {
    const { deps } = fakeDeps({
      error: { code: "22023", message: "invalid_card", details: "cards[0].title" },
    });
    const res = await handleCreateCard(post("/cards", { platform: "x" }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_card", field: "title" } });
  });
});

describe("POST /cards/bulk", () => {
  const cards = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ title: `c${i}`, platform: "x" }));
  it("cria a semana e devolve { cards }", async () => {
    const out = [{ id: ID }];
    const { deps, calls } = fakeDeps({ data: out });
    const res = await handleBulkCreate(post("/cards/bulk", { cards: cards(7) }), deps);
    expect(await res.json()).toEqual({ cards: out });
    expect((calls[0]?.args.p_cards as unknown[]).length).toBe(7);
  });
  it.each([
    ["vazio", { cards: [] }],
    ["51 cartões", { cards: cards(51) }],
    ["sem cards", {}],
    ["cards não é lista", { cards: "x" }],
    ["chave extra", { cards: cards(1), user_id: "x" }],
    ["lista solta", cards(2)],
  ])("recusa %s sem chamar o banco", async (_n, body) => {
    const { deps, calls } = fakeDeps();
    const res = await handleBulkCreate(post("/cards/bulk", body), deps);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_card");
    expect(calls).toHaveLength(0);
  });
  it("mantém o caminho completo do campo", async () => {
    const { deps } = fakeDeps({
      error: { code: "22023", message: "invalid_card", details: "cards[2].platform" },
    });
    const res = await handleBulkCreate(post("/cards/bulk", { cards: cards(3) }), deps);
    expect(await res.json()).toMatchObject({ error: { field: "cards[2].platform" } });
  });
});

describe("PATCH /cards/{id}", () => {
  it("move o cartão", async () => {
    const card = { id: ID, status: "recording" };
    const { deps, calls } = fakeDeps({ data: card });
    const res = await handleUpdateCard(
      req(`/cards/${ID}`, { method: "PATCH", body: json({ status: "recording" }) }),
      deps,
      ID,
    );
    expect(await res.json()).toEqual({ card });
    expect(calls[0]).toEqual({
      fn: "mcp_update_card",
      args: { p_token: TOKEN, p_card_id: ID, p_patch: { status: "recording" } },
    });
  });
  it("id que não é UUID: 404 sem chamar o banco", async () => {
    const { deps, calls } = fakeDeps();
    const res = await handleUpdateCard(
      req("/cards/abc", { method: "PATCH", body: "{}" }),
      deps,
      "abc",
    );
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("card_not_found");
    expect(calls).toHaveLength(0);
  });
  it("campo do patch sem o prefixo", async () => {
    const { deps } = fakeDeps({
      error: { code: "22023", message: "invalid_card", details: "patch.status" },
    });
    const res = await handleUpdateCard(
      req(`/cards/${ID}`, { method: "PATCH", body: json({ status: "x" }) }),
      deps,
      ID,
    );
    expect(await res.json()).toMatchObject({ error: { code: "invalid_card", field: "status" } });
  });
});

describe("corpo", () => {
  it("JSON inválido: 400 invalid_json", async () => {
    const { deps, calls } = fakeDeps();
    const res = await handleCreateCard(
      req("/cards", { method: "POST", body: "{nao e json" }),
      deps,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("invalid_json");
    expect(calls).toHaveLength(0);
  });
  it("sem corpo: 400 invalid_json", async () => {
    const { deps } = fakeDeps();
    const res = await handleCreateCard(req("/cards", { method: "POST" }), deps);
    expect((await res.json()).error.code).toBe("invalid_json");
  });
  it("content-length acima do teto: 413 sem ler", async () => {
    const { deps, calls } = fakeDeps();
    const res = await handleCreateCard(
      req("/cards", {
        method: "POST",
        body: "{}",
        headers: { "content-length": String(MCP_MAX_BODY_BYTES + 1) },
      }),
      deps,
    );
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("payload_too_large");
    expect(calls).toHaveLength(0);
  });
  it("corpo em partes que passa do teto (sem content-length): 413", async () => {
    const { deps, calls } = fakeDeps();
    const chunk = new Uint8Array(256 * 1024).fill(97);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 6) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const request = new Request(`${BASE}/cards`, {
      method: "POST",
      body: stream,
      headers: { authorization: `Bearer ${TOKEN}` },
      // @ts-expect-error duplex é exigido pelo Node para corpo em stream
      duplex: "half",
    });
    const res = await handleCreateCard(request, deps);
    expect(res.status).toBe(413);
    expect(calls).toHaveLength(0);
  });
});

describe("mapeamento de erros do banco", () => {
  const cases: [string, { code?: string; message?: string; details?: string }, number, string][] = [
    ["token", { code: "28000", message: "invalid_token" }, 401, "invalid_token"],
    ["não achou", { code: "P0002", message: "card_not_found" }, 404, "card_not_found"],
    [
      "filtro",
      { code: "22023", message: "invalid_filter", details: "status" },
      400,
      "invalid_filter",
    ],
    ["cartão", { code: "22023", message: "invalid_card", details: "patch" }, 400, "invalid_card"],
    ["data (22007)", { code: "22007", message: "x" }, 400, "invalid_card"],
    ["data (22008)", { code: "22008", message: "x" }, 400, "invalid_card"],
    ["limite por hora", { code: "P0001", message: "rate_limited" }, 429, "rate_limited"],
    [
      "teto de cartões",
      { code: "P0001", message: "card_limit_reached" },
      429,
      "card_limit_reached",
    ],
    ["outro P0001", { code: "P0001", message: "outra" }, 503, "unavailable"],
    [
      "desconhecido",
      { code: "XX000", message: "relation foo does not exist: SECRET" },
      503,
      "unavailable",
    ],
    ["sem código (rede)", { message: "fetch failed" }, 503, "unavailable"],
  ];
  it.each(cases)("%s", async (_n, error, status, code) => {
    const { deps } = fakeDeps({ error });
    const res = await handleWhoami(req("/whoami"), deps);
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body.error.code).toBe(code);
    expect(JSON.stringify(body)).not.toContain("SECRET");
    expect(JSON.stringify(body)).not.toContain("relation");
  });
  it("exceção do cliente vira 503", async () => {
    const deps: McpDeps = {
      rpc: () => {
        throw new Error("boom");
      },
    };
    const res = await handleWhoami(req("/whoami"), deps);
    expect(res.status).toBe(503);
  });
  it("classifyRpcError", () => {
    expect(classifyRpcError({ code: "22023", message: "invalid_filter" })).toBe("invalid_filter");
    expect(classifyRpcError({})).toBeNull();
  });
  it("fieldFromDetail recusa texto fora do formato", () => {
    expect(fieldFromDetail("cards[0].title", "card")).toBe("title");
    expect(fieldFromDetail("patch", "patch")).toBeUndefined();
    expect(fieldFromDetail("tem espaço e <script>", "none")).toBeUndefined();
    expect(fieldFromDetail(null, "none")).toBeUndefined();
  });
});

describe("log nunca traz o token", () => {
  it("nenhum console.* recebe o token, o cabeçalho nem o corpo", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    const { deps } = fakeDeps({ error: { code: "XX000", message: `falhou com ${TOKEN}` } });
    await handleWhoami(req("/whoami"), deps);
    await handleCreateCard(post("/cards", { title: "SEGREDO-NO-CORPO", platform: "x" }), deps);
    await handleListCards(req("/cards", { token: "dino_ruim" }), deps);
    const logged = spies.flatMap((s) => s.mock.calls.flat()).join("\n");
    expect(logged).toContain("mcp-api");
    expect(logged).not.toContain(TOKEN);
    expect(logged).not.toContain("ab12ab12");
    expect(logged).not.toContain("SEGREDO-NO-CORPO");
    expect(logged.toLowerCase()).not.toContain("bearer");
  });
});

describe("NUL (\\u0000) no texto", () => {
  // JSON.stringify gera a sequência \u0000 escapada, como o Claude/Node enviaria.
  it("POST /cards: 400 invalid_card com o campo, sem chamar o banco", async () => {
    const { deps, calls } = fakeDeps();
    const res = await handleCreateCard(post("/cards", { title: "a\u0000b", platform: "x" }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_card", field: "title" } });
    expect(calls).toHaveLength(0);
  });
  it("POST /cards/bulk: campo com o índice do cartão", async () => {
    const { deps, calls } = fakeDeps();
    const cards = [
      { title: "ok", platform: "x" },
      { title: "ok", platform: "x", script: "linha\u0000dois" },
    ];
    const res = await handleBulkCreate(post("/cards/bulk", { cards }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "invalid_card", field: "cards[1].script" },
    });
    expect(calls).toHaveLength(0);
  });
  it("PATCH: 400 com o campo", async () => {
    const { deps, calls } = fakeDeps();
    const res = await handleUpdateCard(
      req(`/cards/${ID}`, { method: "PATCH", body: json({ notes: "x\u0000" }) }),
      deps,
      ID,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_card", field: "notes" } });
    expect(calls).toHaveLength(0);
  });
  it("NUL no nome de uma chave também é recusado", async () => {
    const { deps } = fakeDeps();
    const res = await handleCreateCard(
      post("/cards", { title: "t", platform: "x", ["a\u0000b"]: 1 }),
      deps,
    );
    expect(res.status).toBe(400);
  });
  it("22P05 vindo do banco vira 400 invalid_card (rede de segurança)", async () => {
    const { deps } = fakeDeps({
      error: { code: "22P05", message: "unsupported Unicode escape sequence" },
    });
    const res = await handleCreateCard(post("/cards", { title: "t", platform: "x" }), deps);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_card");
    expect(JSON.stringify(body)).not.toContain("Unicode");
  });
  it("findNulPath: texto normal passa, inclusive emoji e aspas", () => {
    expect(findNulPath({ title: 'olá 🎬 "x" \n', list: ["a", { b: "c" }] })).toBeNull();
  });
});
