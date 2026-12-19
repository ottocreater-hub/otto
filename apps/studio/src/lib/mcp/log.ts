/**
 * Log da API do conector: só rota, status e duração (e o código do Postgres, quando houver).
 * Nunca o cabeçalho Authorization, o corpo, o token nem a mensagem do banco.
 */
export function logMcp(route: string, status: number, startedAt: number, pgCode?: string): void {
  const line = JSON.stringify({
    level: status >= 500 ? "error" : "info",
    scope: "mcp-api",
    route,
    status,
    ms: Math.round(performance.now() - startedAt),
    pg_code: pgCode ?? null,
  });
  if (status >= 500) console.error(line);
  else console.info(line);
}
