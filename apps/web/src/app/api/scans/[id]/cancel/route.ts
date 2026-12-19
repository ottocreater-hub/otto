import { methodNotAllowed } from "@/lib/api/response";
import { createUserClient } from "@/lib/api/default-deps";
import { handleCancelScan } from "@/lib/api/scans";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleCancelScan(request, { createClient: createUserClient }, id);
}

export const { GET, PUT, PATCH, DELETE } = methodNotAllowed("POST");
