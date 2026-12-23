import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MCP_MAX_BODY_BYTES } from "@dino/shared";
import type { McpDeps, RpcResult } from "./handlers";
import { handleRemoteMcp, isAllowedOrigin } from "./remote";

const SITE = "https://otto.example.test";
const URL_MCP = `${SITE}/api/mcp`;
const TOKEN_A = `dino_${"aa".repeat(32)}`;
const TOKEN_B = `dino_${"bb".repeat(32)}`;
const REVOKED = `dino_${"cc".repeat(32)}`;

/**
 * Banco falso com o contrato das funções `mcp_*`: o dono vem só do token. O isolamento real (RPC no Postgres) é provado
 * em `supabase/tests/creators.test.sql`; aqui se prova que a rota usa o token de quem chamou, e nenhum outro.
 */
function fakeDb() {
  const owners: Record<string, string> = { [TOKEN_A]: "a", [TOKEN_B]: "b" };
  const cards: (Record<string, unknown> & { id: string; owner: string })[] = [];
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const fail = (code: string, message: string): RpcResult => ({
    data: null,
    error: { code, message },
  });
  const publicCard = (card: (typeof cards)[number]) =>
    Object.fromEntries(Object.entries(card).filter(([key]) => key !== "owner"));
  const deps: McpDeps = {
    today: () => "2027-01-11",
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      const owner = owners[String(args.p_token)];
      if (!owner) return fail("28000", "invalid_token");
      const mine = cards.filter((c) => c.owner === owner);
      if (fn === "mcp_whoami") return { data: { cards: mine.length }, error: null };
      if (fn === "mcp_list_cards") return { data: mine.map(publicCard), error: null };
      if (fn === "mcp_create_cards") {
        const made = (args.p_cards as Record<string, unknown>[]).map((input) => {
          const card = {
            id: `00000000-0000-4000-8000-${String(cards.length + 1).padStart(12, "0")}`,
            owner,
            status: "idea",
            scheduled_date: null,
            record_date: null,
            hook: "",
            script: "",
            caption: "",
            notes: "",
            source: "mcp",
            images: [],
            ...input,
          };
          cards.push(card);
          return publicCard(card);
        });
        return { data: made, error: null };
      }
      if (fn === "mcp_update_card") {
        const card = mine.find((c) => c.id === args.p_card_id);
        if (!card) return fail("P0002", "card_not_found");
        Object.assign(card, args.p_patch);
        return { data: publicCard(card), error: null };
      }
      return fail("XX000", "unexpected");
    },
  };
  return { deps, cards, calls };
}

/** Cliente OFICIAL do SDK falando com a rota, sem rede. */
async function connect(deps: McpDeps, token: string) {
  const client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(URL_MCP), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: async (url, init) => {
      const request = new Request(url, init);
      if (request.method !== "POST") return new Response(null, { status: 405 });
      return handleRemoteMcp(request, deps, SITE);
    },
  });
  await client.connect(transport);
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { text: string }[])[0]!.text;
  return { isError: result.isError === true, text };
}

const rpcMessage = (method: string, params: unknown = {}) => ({
  jsonrpc: "2.0",
  id: 1,
  method,
  params,
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(URL_MCP, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

afterEach(() => vi.restoreAllMocks());

describe("/api/mcp com o cliente oficial do SDK", () => {
  it("conecta, lista as ferramentas (sem add_card_image), cria, lista, edita e move", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps } = fakeDb();
    const client = await connect(deps, TOKEN_A);

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      "list_cards",
      "create_card",
      "create_cards",
      "update_card",
      "move_card",
    ]);
    expect(JSON.stringify(tools)).not.toContain("add_card_image");
    expect(client.getInstructions()).not.toContain("add_card_image");
    expect(client.getServerVersion()).toMatchObject({ name: "otto" });

    const one = await call(client, "create_card", { title: "Seg", platform: "tiktok" });
    const { card } = JSON.parse(one.text) as { card: { id: string; status: string } };
    expect(card.status).toBe("idea");
    await call(client, "create_cards", { cards: [{ title: "Ter", platform: "youtube" }] });
    await call(client, "update_card", { id: card.id, title: "Seg v2" });
    const moved = await call(client, "move_card", { id: card.id, status: "recording" });
    expect(moved.isError).toBe(false);

    const list = JSON.parse((await call(client, "list_cards")).text) as {
      today: string;
      count: number;
      cards: { title: string; status: string }[];
    };
    expect(list.today).toBe("2027-01-11");
    expect(list.count).toBe(2);
    expect(list.cards[0]).toMatchObject({ title: "Seg v2", status: "recording" });
    await client.close();
  });

  it("o token de B não lê nem altera cartão de A", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps, cards, calls } = fakeDb();
    const a = await connect(deps, TOKEN_A);
    const made = await call(a, "create_card", { title: "segredo de A", platform: "tiktok" });
    const { id } = (JSON.parse(made.text) as { card: { id: string } }).card;

    calls.length = 0;
    const b = await connect(deps, TOKEN_B);
    expect((await call(b, "list_cards")).text).not.toContain("segredo de A");
    for (const [name, args] of [
      ["update_card", { id, title: "hack" }],
      ["move_card", { id, status: "published" }],
    ] as const) {
      const out = await call(b, name, args);
      expect(out.isError).toBe(true);
      expect(out.text).toContain("Card not found");
      expect(out.text).not.toContain("segredo de A");
    }
    expect(cards[0]).toMatchObject({ title: "segredo de A", status: "idea" });
    expect(new Set(calls.map((c) => c.args.p_token))).toEqual(new Set([TOKEN_B]));
  });

  it("mantém as validações das rotas (mesma mensagem) e nunca loga o token nem o texto do cartão", async () => {
    const lines: string[] = [];
    for (const level of ["info", "error", "warn", "log"] as const) {
      vi.spyOn(console, level).mockImplementation((...args) => void lines.push(args.join(" ")));
    }
    const { deps } = fakeDb();
    const client = await connect(deps, TOKEN_A);
    const bad = await call(client, "create_card", {
      title: "texto\u0000secreto",
      platform: "tiktok",
    });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain('Invalid card data at "title"');
    const log = lines.join("\n");
    expect(log).toContain("POST /api/mcp");
    expect(log).not.toContain(TOKEN_A);
    expect(log).not.toContain("secreto");
  });
});

describe("/api/mcp: segurança", () => {
  const init = rpcMessage("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "x", version: "1" },
  });

  it.each([
    ["sem token", {}],
    ["formato errado", { authorization: "Bearer abc" }],
    ["desconhecido", bearer(`dino_${"dd".repeat(32)}`)],
    ["revogado", bearer(REVOKED)],
  ] as [string, Record<string, string>][])("401 %s", async (_name, headers) => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps } = fakeDb();
    for (const body of [init, rpcMessage("tools/list")]) {
      const res = await handleRemoteMcp(post(body, headers), deps, SITE);
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toBe("Bearer");
    }
  });

  it("Origin: sem cabeçalho, do site e do Claude passam; qualquer outro é 403 sem tocar no banco", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(isAllowedOrigin(null, SITE)).toBe(true);
    expect(isAllowedOrigin(SITE, `${SITE}/`)).toBe(true);
    expect(isAllowedOrigin("https://claude.ai", SITE)).toBe(true);
    for (const origin of ["https://evil.example", "null", `${SITE}.evil.example`]) {
      const { deps, calls } = fakeDb();
      const res = await handleRemoteMcp(post(init, { ...bearer(TOKEN_A), origin }), deps, SITE);
      expect(res.status).toBe(403);
      expect(calls).toEqual([]);
    }
  });

  it("corpo grande é 413, JSON quebrado é 400 e lote JSON-RPC é recusado", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps, calls } = fakeDb();
    const big = await handleRemoteMcp(
      post("x".repeat(MCP_MAX_BODY_BYTES + 1), bearer(TOKEN_A)),
      deps,
      SITE,
    );
    expect(big.status).toBe(413);
    expect((await handleRemoteMcp(post("{", bearer(TOKEN_A)), deps, SITE)).status).toBe(400);
    calls.length = 0;
    const batch = await handleRemoteMcp(
      post(
        [1, 2].map(() => rpcMessage("tools/call", { name: "list_cards" })),
        bearer(TOKEN_A),
      ),
      deps,
      SITE,
    );
    expect(batch.status).toBe(400);
    expect(calls.map((c) => c.fn)).toEqual(["mcp_whoami"]);
  });

  it("não há sessão e a resposta não é guardada em cache", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { deps } = fakeDb();
    const res = await handleRemoteMcp(post(init, bearer(TOKEN_A)), deps, SITE);
    expect(res.status).toBe(200);
    expect(res.headers.get("mcp-session-id")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});
