export type Config = {
  /** Origem do studio (a API do conector), sem barra final. */
  apiUrl: string;
  /** Token pessoal. Nunca logar, nunca incluir em mensagens de erro, nunca ir em URL. */
  token: string;
  timeoutMs: number;
};

export class ConfigError extends Error {}

// 30 s: margem para a primeira chamada a uma rota fria do studio (compilação a frio no next dev).
export const DEFAULT_TIMEOUT_MS = 30_000;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Lê `DINO_TOKEN` (obrigatório) e `DINO_API_URL` (padrão http://localhost:3000). O processo não recebe nenhuma
 * chave do Supabase: só o token pessoal e a URL do studio. `http` só para loopback; qualquer outro host exige https.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const token = (env.DINO_TOKEN ?? "").trim();
  if (!token) {
    throw new ConfigError(
      "DINO_TOKEN is not set. Create a personal token on the Otto platform (Connect page) and put it in the MCP server environment.",
    );
  }
  if (!/^dino_[0-9a-f]{64}$/.test(token)) {
    throw new ConfigError(
      "DINO_TOKEN does not look like a Otto personal token (expected dino_ followed by 64 hex characters).",
    );
  }
  const raw = (env.DINO_API_URL ?? "http://localhost:3000").trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError("DINO_API_URL is not a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigError("DINO_API_URL must use http or https.");
  }
  if (url.protocol === "http:" && !LOOPBACK.has(url.hostname)) {
    throw new ConfigError("DINO_API_URL must use https unless it points to localhost.");
  }
  if (url.username || url.password) {
    throw new ConfigError("DINO_API_URL must not contain credentials.");
  }
  const timeoutMs = Number(env.DINO_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  return {
    apiUrl: url.origin,
    token,
    timeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs >= 1_000 && timeoutMs <= 60_000
        ? timeoutMs
        : DEFAULT_TIMEOUT_MS,
  };
}
