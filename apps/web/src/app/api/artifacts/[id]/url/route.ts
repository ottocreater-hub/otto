import { methodNotAllowed } from "@/lib/api/response";
import { handleArtifactUrl } from "@/lib/api/artifacts";
import { createUserClient } from "@/lib/api/default-deps";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleArtifactUrl(request, { createClient: createUserClient }, id);
}

export const { POST, PUT, PATCH, DELETE } = methodNotAllowed("GET");
