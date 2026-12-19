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

export const TOKEN_PLACEHOLDER = "\u0001TOKEN\u0001";

export function claudeCodeCommand(opts: { node: string; file: string; apiUrl: string }): string {
  return [
    "claude mcp add otto \\",
    `  -e DINO_TOKEN=${TOKEN_PLACEHOLDER} \\`,
    `  -e DINO_API_URL=${shellQuote(opts.apiUrl)} \\`,
    `  -- ${shellQuote(opts.node)} ${shellQuote(opts.file)}`,
  ].join("\n");
}

export function claudeDesktopConfig(opts: { node: string; file: string; apiUrl: string }): string {
  return `{
  "mcpServers": {
    "otto": {
      "command": ${JSON.stringify(opts.node)},
      "args": [${JSON.stringify(opts.file)}],
      "env": {
        "DINO_TOKEN": "${TOKEN_PLACEHOLDER}",
        "DINO_API_URL": ${JSON.stringify(opts.apiUrl)}
      }
    }
  }
}`;
}
