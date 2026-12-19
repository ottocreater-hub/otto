import { methodNotAllowed } from "@/lib/api/response";
import { resolveAndCheck } from "@dino/shared/server";
import { handleCreateProject } from "@/lib/api/projects";
import { createUserClient } from "@/lib/api/default-deps";
import { projectCreateLimiter } from "@/lib/api/rate-limit";

export async function POST(request: Request) {
  return handleCreateProject(request, {
    createClient: createUserClient,
    limiter: projectCreateLimiter,
    resolveAndCheck: (host) => resolveAndCheck(host),
  });
}

export const { GET, PUT, PATCH, DELETE } = methodNotAllowed("POST");
