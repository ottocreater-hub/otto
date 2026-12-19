import { methodNotAllowed } from "@/lib/api/response";
import { createUserClient } from "@/lib/api/default-deps";
import { handleGetScan } from "@/lib/api/scans";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleGetScan(request, { createClient: createUserClient }, id);
}

export const { POST, PUT, PATCH, DELETE } = methodNotAllowed("GET");
