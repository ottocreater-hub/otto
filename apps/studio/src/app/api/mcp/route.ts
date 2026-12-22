import { getSiteUrl } from "@/lib/env";
import { mcpDeps } from "@/lib/mcp/default-deps";
import { handleRemoteMcp } from "@/lib/mcp/remote";
import { mcpMethodNotAllowed } from "@/lib/mcp/response";

export async function POST(request: Request) {
  return handleRemoteMcp(request, mcpDeps(), getSiteUrl());
}

// Sem sessão: não há stream para abrir (GET) nem sessão para encerrar (DELETE).
export const { GET, PUT, PATCH, DELETE, HEAD, OPTIONS } = mcpMethodNotAllowed("POST");
