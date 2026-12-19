import { TARGET_URL_POLICY, parseTargetUrl } from "@dino/shared";
import { CreateProjectSchema } from "@dino/shared/schemas";
import type { TargetRefusalReason } from "@dino/shared";
import type { ResolveAndCheckResult } from "@dino/shared/server";
import { requestLocale } from "./locale";
import { logApiError } from "./log";
import type { RateLimiter } from "./rate-limit";
import { apiError, jsonResponse, readJsonBody } from "./response";
import { requireUser, type CreateClient } from "./session";

export interface CreateProjectDeps {
  createClient: CreateClient;
  limiter: RateLimiter;
  /** `resolveAndCheck` de `@dino/shared/server` (injetável para teste). */
  resolveAndCheck: (host: string) => Promise<ResolveAndCheckResult>;
}

/** Recusas de política (o alvo nunca será aceito) × URL malformada ou que não resolve. */
function refusalCode(reason: TargetRefusalReason) {
  return reason === "hostname_blocked" ||
    reason === "ip_literal_not_allowed" ||
    reason === "blocked_ip"
    ? "target_blocked"
    : "invalid_url";
}

/**
 * `POST /api/projects`. A ORDEM é parte do contrato de segurança (plano 7.6, item 5):
 *   1. sessão (`getUser`)  →  2. rate limit por usuário  →  3. corpo + zod + checkbox
 *   →  4. `parseTargetUrl`  →  5. `resolveAndCheck` (DNS)  →  6. insert com a sessão do usuário.
 * O DNS vem por último: `dns.lookup` usa o threadpool do libuv e não pode ser acionado sem sessão
 * nem acima do limite. O DNS aqui é só a primeira camada (UX); a barreira real é o egress-proxy (W2).
 */
export async function handleCreateProject(
  request: Request,
  deps: CreateProjectDeps,
): Promise<Response> {
  const route = "POST /api/projects";
  const supabase = await deps.createClient();

  const session = await requireUser(supabase);
  if (!session.ok) return apiError("unauthenticated");

  const limit = deps.limiter.check(session.userId);
  if (!limit.ok) return apiError("rate_limited", { retryAfterSeconds: limit.retryAfterSeconds });

  const body = await readJsonBody(request);
  if (!body.ok) return apiError("invalid_request");

  const parsedBody = CreateProjectSchema.safeParse(body.value);
  if (!parsedBody.success) {
    const fields = [
      ...new Set(parsedBody.error.issues.map((issue) => String(issue.path[0] ?? "body"))),
    ];
    return apiError("invalid_request", { fields });
  }
  const { name, url, authorization } = parsedBody.data;
  // Sem o campo, vale o idioma que a UI mostrou (mesmo resolvedor do proxy), sempre da allowlist.
  const authorization_locale = parsedBody.data.authorization_locale ?? requestLocale(request);
  if (authorization !== true) return apiError("authorization_required");

  const target = parseTargetUrl(url, TARGET_URL_POLICY);
  if (!target.ok) return apiError(refusalCode(target.reason), { reason: target.reason });

  const resolved = await deps.resolveAndCheck(target.url.hostname);
  if (!resolved.ok) {
    // Só o motivo do enum. Os IPs resolvidos nunca vão para o cliente nem para o log.
    return apiError(refusalCode(resolved.reason), { reason: resolved.reason });
  }

  const { data, error } = await supabase
    .from("projects")
    .insert({
      name,
      base_url: target.href,
      authorization_statement_version: "v1",
      authorization_locale,
    })
    .select("id, name, base_url, created_at")
    .single();

  if (error || !data) {
    // 23514 = CHECK de base_url/name no banco recusou o que a camada 1 aceitou.
    if (error?.code === "23514") return apiError("invalid_url", { reason: "invalid_url" });
    logApiError(route, "internal_error", error?.code);
    return apiError("internal_error");
  }
  return jsonResponse({ project: data }, 201);
}
