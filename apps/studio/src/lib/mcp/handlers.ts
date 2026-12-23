import {
  LIST_LIMIT_MAX,
  MAX_CARDS_PER_BATCH,
  PLATFORMS,
  STATUSES,
  isIsoDate,
  type Card,
  type McpErrorCode,
} from "@dino/shared";
import { bearerToken } from "./auth";
import { rpcErrorResponse, type FieldScope, type RpcError } from "./errors";
import { logMcp } from "./log";
import { mcpError, mcpJson, readMcpBody } from "./response";

export type RpcResult = { data: unknown; error: RpcError | null };

/** O que as rotas precisam do banco: uma chamada de RPC. Nos testes vira um fake. */
export interface McpDeps {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
  /** Hoje no fuso `TODAY_TIME_ZONE` (YYYY-MM-DD). Injetável nos testes. */
  today?: () => string;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fuso do `today` enviado ao Claude. Fixo por ora: o servidor de produção roda em UTC. */
export const TODAY_TIME_ZONE = "America/Sao_Paulo";

const todayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TODAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data de hoje (YYYY-MM-DD) em `TODAY_TIME_ZONE`, qualquer que seja o fuso do servidor. */
export function localToday(now: Date = new Date()): string {
  return todayFormat.format(now);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Esqueleto comum: mede a duração, loga só rota/status/duração, exige o Bearer ANTES de qualquer outra coisa
 * (sem token válido no formato não há leitura de corpo nem chamada ao banco) e nunca deixa uma exceção vazar.
 */
export async function run(
  route: string,
  request: Request,
  fn: (token: string) => Promise<{ response: Response; pgCode?: string }>,
): Promise<Response> {
  const startedAt = performance.now();
  let out: { response: Response; pgCode?: string };
  try {
    const token = bearerToken(request);
    out = token ? await fn(token) : { response: mcpError("invalid_token") };
  } catch {
    out = { response: mcpError("unavailable") };
  }
  logMcp(route, out.response.status, startedAt, out.pgCode);
  return out.response;
}

/** Chama o RPC e devolve `data` ou a resposta de erro já mapeada. */
export async function callRpc(
  deps: McpDeps,
  fn: string,
  args: Record<string, unknown>,
  scope: FieldScope,
): Promise<{ data: unknown } | { response: Response; pgCode?: string }> {
  const { data, error } = await deps.rpc(fn, args);
  if (error) return rpcErrorResponse(error, scope);
  return { data };
}

/** Caminho (`title`, `cards[2].script`) da primeira string com NUL (\u0000) no JSON, ou `null`. O Postgres não guarda NUL em texto. */
export function findNulPath(value: unknown, path = ""): string | null {
  if (typeof value === "string") return value.includes("\u0000") ? path || "body" : null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findNulPath(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
  } else if (isPlainObject(value)) {
    for (const [key, v] of Object.entries(value)) {
      const here = path ? `${path}.${key}` : key;
      if (key.includes("\u0000")) return here.replaceAll("\u0000", "?");
      const hit = findNulPath(v, here);
      if (hit) return hit;
    }
  }
  return null;
}

function badBody(code: McpErrorCode, field?: string) {
  return { response: mcpError(code, field) };
}

// ---------------------------------------------------------------------------------------------------------------------

export function handleWhoami(request: Request, deps: McpDeps): Promise<Response> {
  return run("GET /api/mcp/whoami", request, async (token) => {
    const r = await callRpc(deps, "mcp_whoami", { p_token: token }, "none");
    if ("response" in r) return r;
    const body = isPlainObject(r.data) ? r.data : {};
    return {
      response: mcpJson({
        ok: true,
        cards: Number(body.cards ?? 0),
        today: (deps.today ?? localToday)(),
      }),
    };
  });
}

const FILTER_KEYS = new Set(["status", "platform", "from", "to", "limit"]);

export function handleListCards(request: Request, deps: McpDeps): Promise<Response> {
  return run("GET /api/mcp/cards", request, async (token) => {
    const params = new URL(request.url).searchParams;
    for (const key of params.keys()) {
      if (!FILTER_KEYS.has(key)) return badBody("invalid_filter", key);
    }
    const args: Record<string, unknown> = { p_token: token };
    const one = (key: string): string | null | "dup" => {
      const all = params.getAll(key);
      if (all.length > 1) return "dup";
      return all[0] ?? null;
    };

    const status = one("status");
    if (status === "dup" || (status !== null && !(STATUSES as readonly string[]).includes(status)))
      return badBody("invalid_filter", "status");
    if (status) args.p_status = status;

    const platform = one("platform");
    if (
      platform === "dup" ||
      (platform !== null && !(PLATFORMS as readonly string[]).includes(platform))
    )
      return badBody("invalid_filter", "platform");
    if (platform) args.p_platform = platform;

    for (const [key, arg] of [
      ["from", "p_from"],
      ["to", "p_to"],
    ] as const) {
      const v = one(key);
      if (v === "dup" || (v !== null && !isIsoDate(v))) return badBody("invalid_filter", key);
      if (v) args[arg] = v;
    }

    const limit = one("limit");
    if (limit !== null) {
      const n = limit === "dup" || !/^\d{1,4}$/.test(limit) ? NaN : Number(limit);
      if (!Number.isInteger(n) || n < 1 || n > LIST_LIMIT_MAX)
        return badBody("invalid_filter", "limit");
      args.p_limit = n;
    }

    const r = await callRpc(deps, "mcp_list_cards", args, "none");
    if ("response" in r) return r;
    return { response: mcpJson({ cards: (Array.isArray(r.data) ? r.data : []) as Card[] }) };
  });
}

export function handleCreateCard(request: Request, deps: McpDeps): Promise<Response> {
  return run("POST /api/mcp/cards", request, async (token) => {
    const body = await readMcpBody(request);
    if (!body.ok) return badBody(body.code);
    if (!isPlainObject(body.value)) return badBody("invalid_card", "body");
    const nul = findNulPath(body.value);
    if (nul) return badBody("invalid_card", nul);
    const r = await callRpc(
      deps,
      "mcp_create_cards",
      { p_token: token, p_cards: [body.value] },
      "card",
    );
    if ("response" in r) return r;
    const card = Array.isArray(r.data) ? r.data[0] : undefined;
    if (!card) return { response: mcpError("unavailable") };
    return { response: mcpJson({ card }) };
  });
}

export function handleBulkCreate(request: Request, deps: McpDeps): Promise<Response> {
  return run("POST /api/mcp/cards/bulk", request, async (token) => {
    const body = await readMcpBody(request);
    if (!body.ok) return badBody(body.code);
    if (!isPlainObject(body.value) || !Array.isArray(body.value.cards))
      return badBody("invalid_card", "cards");
    for (const key of Object.keys(body.value)) {
      if (key !== "cards") return badBody("invalid_card", key);
    }
    const cards = body.value.cards as unknown[];
    if (cards.length < 1 || cards.length > MAX_CARDS_PER_BATCH)
      return badBody("invalid_card", "cards");
    const nul = findNulPath(body.value);
    if (nul) return badBody("invalid_card", nul);
    const r = await callRpc(deps, "mcp_create_cards", { p_token: token, p_cards: cards }, "cards");
    if ("response" in r) return r;
    return { response: mcpJson({ cards: Array.isArray(r.data) ? r.data : [] }) };
  });
}

export function handleUpdateCard(request: Request, deps: McpDeps, id: string): Promise<Response> {
  return run("PATCH /api/mcp/cards/{id}", request, async (token) => {
    if (!UUID.test(id)) return badBody("card_not_found");
    const body = await readMcpBody(request);
    if (!body.ok) return badBody(body.code);
    if (!isPlainObject(body.value)) return badBody("invalid_card", "body");
    const nul = findNulPath(body.value);
    if (nul) return badBody("invalid_card", nul);
    const r = await callRpc(
      deps,
      "mcp_update_card",
      { p_token: token, p_card_id: id.toLowerCase(), p_patch: body.value },
      "patch",
    );
    if ("response" in r) return r;
    if (!isPlainObject(r.data)) return { response: mcpError("unavailable") };
    return { response: mcpJson({ card: r.data }) };
  });
}
