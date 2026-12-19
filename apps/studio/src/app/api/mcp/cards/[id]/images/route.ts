import { mcpImageDeps } from "@/lib/mcp/default-deps";
import { handleAddCardImage } from "@/lib/mcp/images";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleAddCardImage(request, mcpImageDeps(), id);
}

export const { GET, PUT, PATCH, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("POST");
