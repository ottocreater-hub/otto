import { DinoApi, createRemoteServer, type Logger } from "@dino/mcp/remote";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  callRpc,
  handleBulkCreate,
  handleCreateCard,
  handleListCards,
  handleUpdateCard,
  handleWhoami,
  run,
  type McpDeps,
} from "./handlers";
import { mcpError, mcpJson, readMcpBody } from "./response";

/**
 * Conexão remota do Claude: MCP Streamable HTTP sem estado (um servidor por requisição, sem sessão, sem SSE).
 *
 * Não há regra de negócio aqui. As ferramentas são as do conector local (`@dino/mcp`) e cada chamada delas cai nos
 * mesmos handlers das rotas `/api/mcp/*`, dentro do próprio processo, sem ida à rede.
 */

/** Endereço fictício: as chamadas do conector nunca saem do processo. */
const INTERNAL_URL = "http://otto.internal";

/** Origens do próprio Claude, além da do site. O acesso continua exigindo o token no cabeçalho. */
const CLAUDE_ORIGINS = ["https://claude.ai", "https://claude.com"];

/**
 * A especificação MCP exige recusar `Origin` desconhecido (DNS rebinding). Clientes fora do navegador não mandam
 * `Origin`. O endereço permitido vem da configuração, nunca do `Host` da requisição (que o atacante controla).
 */
export function isAllowedOrigin(origin: string | null, siteUrl: string): boolean {
  if (origin === null) return true;
  return origin === new URL(siteUrl).origin || CLAUDE_ORIGINS.includes(origin);
}

/** `fetch` do conector local apontado para os handlers: mesma validação, mesmos erros, mesmas mensagens. */
export function inProcessFetch(deps: McpDeps): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    const { method } = request;
    if (method === "GET" && pathname === "/api/mcp/whoami") return handleWhoami(request, deps);
    if (method === "GET" && pathname === "/api/mcp/cards") return handleListCards(request, deps);
    if (method === "POST" && pathname === "/api/mcp/cards") return handleCreateCard(request, deps);
    if (method === "POST" && pathname === "/api/mcp/cards/bulk")
      return handleBulkCreate(request, deps);
    const card = /^\/api\/mcp\/cards\/([^/]+)$/.exec(pathname);
    if (method === "PATCH" && card)
      return handleUpdateCard(request, deps, decodeURIComponent(card[1]!));
    return mcpError("method_not_allowed");
  };
}

/** Só o nome da ferramenta e o tipo do erro: nunca argumentos, texto de cartão ou token. */
const logger: Logger = {
  info: () => {},
  error: (message, fields) =>
    console.error(JSON.stringify({ level: "error", scope: "mcp-remote", message, ...fields })),
};

const protocolError = (status: number, code: number, message: string) =>
  mcpJson({ jsonrpc: "2.0", error: { code, message }, id: null }, status);

export async function handleRemoteMcp(
  request: Request,
  deps: McpDeps,
  siteUrl: string,
): Promise<Response> {
  if (!isAllowedOrigin(request.headers.get("origin"), siteUrl))
    return protocolError(403, -32000, "Origin not allowed.");

  return run("POST /api/mcp", request, async (token) => {
    // O token é conferido no banco antes de ler o corpo: desconhecido ou revogado é 401, não erro de ferramenta.
    const who = await callRpc(deps, "mcp_whoami", { p_token: token }, "none");
    if ("response" in who) return who;

    const body = await readMcpBody(request);
    if (!body.ok) return { response: mcpError(body.code) };
    // Sem lotes JSON-RPC (saíram da especificação): um corpo só não dispara milhares de consultas.
    if (Array.isArray(body.value))
      return { response: protocolError(400, -32600, "Batch requests are not supported.") };

    const api = new DinoApi(
      { apiUrl: INTERNAL_URL, token, timeoutMs: 30_000 },
      inProcessFetch(deps),
    );
    const server = createRemoteServer(api, logger);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(request, { parsedBody: body.value });
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      return { response: new Response(response.body, { status: response.status, headers }) };
    } finally {
      await server.close();
    }
  });
}
