import { handleWhoami } from "@/lib/mcp/handlers";
import { mcpDeps } from "@/lib/mcp/default-deps";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

// Rota dinâmica por natureza (lê cabeçalho e fala com o banco); nunca cacheada.
export async function GET(request: Request) {
  return handleWhoami(request, mcpDeps());
}

export const { POST, PUT, PATCH, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("GET");
