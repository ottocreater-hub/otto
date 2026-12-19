import { handleUpdateCard } from "@/lib/mcp/handlers";
import { mcpDeps } from "@/lib/mcp/default-deps";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleUpdateCard(request, mcpDeps(), id);
}

export const { GET, POST, PUT, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("PATCH");
