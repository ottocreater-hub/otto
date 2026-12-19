import { handleCreateCard, handleListCards } from "@/lib/mcp/handlers";
import { mcpDeps } from "@/lib/mcp/default-deps";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

export async function GET(request: Request) {
  return handleListCards(request, mcpDeps());
}

export async function POST(request: Request) {
  return handleCreateCard(request, mcpDeps());
}

export const { PUT, PATCH, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("GET, POST");
