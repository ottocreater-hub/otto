import { pino, type DestinationStream, type Logger } from "pino";

/**
 * Logger do orchestrator (plano 7.x): JSON no stdout, com `redact` para chaves sensíveis.
 * Regras de uso (a revisão confere):
 * - só hostnames e IDs; nunca URL completa, query, corpo nem mensagem crua de exceção (use `describeError`);
 * - nunca `SUPABASE_SECRET_KEY` nem `BROWSER_WS_ENDPOINT` (o caminho do WebSocket é segredo).
 */

export type { Logger };

export const REDACT_PATHS = [
  "*.key",
  "*.token",
  "*.authorization",
  "*.cookie",
  "*.password",
  "*.secret",
  "*.SUPABASE_SECRET_KEY",
  "SUPABASE_SECRET_KEY",
  "key",
  "token",
  "authorization",
  "cookie",
  "password",
];

export function createLogger(level: string, destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      base: { app: "dino-orchestrator" },
      redact: { paths: REDACT_PATHS, censor: "[redacted]" },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    destination,
  );
}

/**
 * Resumo seguro de um erro para log: nome e código curto, nunca `message` nem `stack`
 * (podem trazer URL com query, caminho do WebSocket ou trecho de resposta do servidor).
 */
export function describeError(error: unknown): { error_name: string; error_code?: string } {
  if (typeof error !== "object" || error === null) return { error_name: "NonError" };
  const name = (error as { name?: unknown }).name;
  const code = (error as { code?: unknown }).code;
  const out: { error_name: string; error_code?: string } = {
    error_name: typeof name === "string" ? name.slice(0, 64) : "Error",
  };
  if (typeof code === "string" && /^[A-Za-z0-9_:.-]{1,64}$/.test(code)) out.error_code = code;
  return out;
}

/** Só o host de uma URL, para log. Entrada inválida vira `invalid`. */
export function hostForLog(url: string): string {
  try {
    return new URL(url).host.slice(0, 255);
  } catch {
    return "invalid";
  }
}
