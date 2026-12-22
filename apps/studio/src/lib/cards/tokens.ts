/** Linha de `api_tokens` como o navegador pode ler (nunca o hash). */
export type ApiTokenRow = {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export const TOKEN_COLUMNS = "id,name,prefix,created_at,last_used_at,revoked_at";

export type ConnectionState = "connected" | "waiting" | "none";

/**
 * Estado da conexão com o Claude, só com o que o navegador pode ler (nunca o hash):
 * - `connected`: existe token ATIVO (não revogado) que já foi usado ao menos uma vez; `lastUsedAt` é o uso mais recente;
 * - `waiting`: há token ativo, mas nenhum foi usado ainda;
 * - `none`: nenhum token ativo.
 * Sem janela de tempo: um token já usado continua "conectado" (o "último uso há X" mostra a idade).
 */
export function connectionStatus(tokens: readonly ApiTokenRow[]): {
  state: ConnectionState;
  lastUsedAt: string | null;
} {
  const active = tokens.filter((t) => t.revoked_at === null);
  let lastUsedAt: string | null = null;
  for (const t of active) {
    if (t.last_used_at === null) continue;
    if (lastUsedAt === null || new Date(t.last_used_at) > new Date(lastUsedAt)) {
      lastUsedAt = t.last_used_at;
    }
  }
  if (lastUsedAt !== null) return { state: "connected", lastUsedAt };
  return { state: active.length > 0 ? "waiting" : "none", lastUsedAt: null };
}

export function isConnected(tokens: readonly ApiTokenRow[]): boolean {
  return connectionStatus(tokens).state === "connected";
}

/** Aspas simples só quando o caminho tem algo além de letras, números e `_ . / : @ -`. */
export function shellQuote(value: string): string {
  return /^[A-Za-z0-9_./:@+-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Mensagem para quando `create_api_token` falha. Pede login se a sessão acabou: o banco responde `not_authenticated`
 * (sessão encerrada em outro aparelho, com o JWT ainda no prazo) ou 401 (JWT vencido ou já sem sessão).
 */
export function createTokenErrorKey(
  error: { message: string } | null,
  status: number,
): "reloginError" | "limitError" | "createError" {
  if (status === 401 || error?.message.includes("not_authenticated")) return "reloginError";
  return error?.message.includes("token_limit_reached") ? "limitError" : "createError";
}

export const TOKEN_PLACEHOLDER = "\u0001TOKEN\u0001";

/** Comando de uma linha do Claude Code para a conexão remota (`/api/mcp`). */
export function claudeCodeCommand(mcpUrl: string): string {
  return `claude mcp add --scope user --transport http otto ${shellQuote(mcpUrl)} --header "Authorization: Bearer ${TOKEN_PLACEHOLDER}"`;
}

/**
 * O arquivo de configuração do Claude Desktop só roda processos locais, então a ponte é o `mcp-remote`, com versão
 * FIXA (roda no computador da pessoa e vê o token). A 0.19.0 usa `undici` 7, que pede Node 20.18.1 ou mais novo.
 */
export const MCP_REMOTE_PACKAGE = "mcp-remote@0.19.0";

/**
 * O cabeçalho vai sem espaço em `args` e o valor em `env`: há versões do Claude Desktop (Windows) que quebram
 * argumentos com espaço (contorno documentado no README do mcp-remote).
 */
export function claudeDesktopConfig(mcpUrl: string): string {
  return `{
  "mcpServers": {
    "otto": {
      "command": "npx",
      "args": [
        "-y",
        "${MCP_REMOTE_PACKAGE}",
        ${JSON.stringify(mcpUrl)},
        "--transport",
        "http-only",
        "--no-oauth",
        "--header",
        "Authorization:\${AUTH_HEADER}"
      ],
      "env": {
        "AUTH_HEADER": "Bearer ${TOKEN_PLACEHOLDER}"
      }
    }
  }
}`;
}
