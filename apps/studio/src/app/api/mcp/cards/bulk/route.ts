import { handleBulkCreate } from "@/lib/mcp/handlers";
import { mcpDeps } from "@/lib/mcp/default-deps";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

export async function POST(request: Request) {
  return handleBulkCreate(request, mcpDeps());
}

export const { GET, PUT, PATCH, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("POST");
