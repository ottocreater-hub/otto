import { methodNotAllowed } from "@/lib/api/response";
import { createUserClient } from "@/lib/api/default-deps";
import { handleCreateScan } from "@/lib/api/scans";

export async function POST(request: Request) {
  return handleCreateScan(request, { createClient: createUserClient });
}

export const { GET, PUT, PATCH, DELETE } = methodNotAllowed("POST");
