/**
 * Log de erros da API. Só código estável e código do Postgres: nunca mensagem do banco, URL do alvo,
 * URL assinada, cookie nem token (plano da B2: "logs sem URL completa nem tokens").
 */
export function logApiError(route: string, code: string, pgCode?: string): void {
  console.error(JSON.stringify({ level: "error", route, code, pg_code: pgCode ?? null }));
}
