import { CreateScanSchema, ResourceIdSchema } from "@dino/shared/schemas";
import { logApiError } from "./log";
import { requestLocale } from "./locale";
import { apiError, jsonResponse, readJsonBody } from "./response";
import { requireUser, type CreateClient, type DinoClient } from "./session";

export interface ScanDeps {
  createClient: CreateClient;
}

type PgError = { message?: string; code?: string };

/**
 * Mapeia o erro das RPCs para código estável. O texto do Postgres nunca chega ao cliente:
 * só reconhecemos as mensagens que nós mesmos levantamos nas funções SQL.
 */
function rpcErrorResponse(route: string, error: PgError): Response {
  switch (error.message) {
    case "scan_already_active":
      return apiError("scan_already_active");
    case "daily_scan_limit":
      return apiError("daily_scan_limit");
    case "project_not_found":
      return apiError("not_found");
    case "scan_not_cancellable":
      return apiError("scan_not_cancellable");
    case "invalid_locale":
      // 22023: nunca deveria ocorrer (o idioma vem da allowlist), mas é erro de requisição, não 500.
      return apiError("invalid_request", { fields: ["locale"] });
    case "not_authenticated":
      return apiError("unauthenticated");
    default:
      logApiError(route, "internal_error", error.code);
      return apiError("internal_error");
  }
}

/** `POST /api/scans` → `rpc('request_scan')`. Projeto alheio ou inexistente: 404. */
export async function handleCreateScan(request: Request, deps: ScanDeps): Promise<Response> {
  const route = "POST /api/scans";
  const supabase = await deps.createClient();
  const session = await requireUser(supabase);
  if (!session.ok) return apiError("unauthenticated");

  const body = await readJsonBody(request);
  if (!body.ok) return apiError("invalid_request");
  const parsed = CreateScanSchema.safeParse(body.value);
  if (!parsed.success) return apiError("invalid_request", { fields: ["project_id"] });

  const { data, error } = await supabase.rpc("request_scan", {
    p_project_id: parsed.data.project_id,
    p_locale: requestLocale(request),
  });
  if (error) return rpcErrorResponse(route, error);
  return jsonResponse({ scan_id: data }, 201);
}

async function scanExists(supabase: DinoClient, scanId: string) {
  return supabase.from("scans").select("id").eq("id", scanId).maybeSingle();
}

/**
 * `POST /api/scans/[id]/cancel` → `rpc('cancel_scan')`.
 * Antes da RPC, o scan é lido com a sessão (RLS): se não for do usuário, 404 — a RPC sozinha devolveria
 * `scan_not_cancellable` e deixaria distinguir "não existe" de "existe, mas é de outro".
 */
export async function handleCancelScan(
  _request: Request,
  deps: ScanDeps,
  scanId: string,
): Promise<Response> {
  const route = "POST /api/scans/[id]/cancel";
  const supabase = await deps.createClient();
  const session = await requireUser(supabase);
  if (!session.ok) return apiError("unauthenticated");

  if (!ResourceIdSchema.safeParse(scanId).success) return apiError("not_found");

  const found = await scanExists(supabase, scanId);
  if (found.error) {
    logApiError(route, "internal_error", found.error.code);
    return apiError("internal_error");
  }
  if (!found.data) return apiError("not_found");

  const { error } = await supabase.rpc("cancel_scan", { p_scan_id: scanId });
  if (error) return rpcErrorResponse(route, error);
  return jsonResponse({ ok: true });
}

/**
 * Colunas devolvidas ao cliente. Ficam de fora: locked_by, lease, attempts, config e o `storage_path`,
 * e também `error_message`, `expected` e `observed`: são texto em inglês para suporte, e a web traduz
 * pelo código e pela evidência (docs/planos/i18n.md §3).
 */
const SCAN_SELECT =
  "id, project_id, status, target_url, summary, error_code, cancel_requested_at, created_at, started_at, finished_at, test_cases(id, category, name, status, evidence, created_at), scan_artifacts(id, artifact_type, content_type, size_bytes, metadata, created_at)";

/** `GET /api/scans/[id]`: scan + test_cases + artifacts, tudo por RLS. Alheio ou inexistente: 404. */
export async function handleGetScan(
  _request: Request,
  deps: ScanDeps,
  scanId: string,
): Promise<Response> {
  const route = "GET /api/scans/[id]";
  const supabase = await deps.createClient();
  const session = await requireUser(supabase);
  if (!session.ok) return apiError("unauthenticated");

  if (!ResourceIdSchema.safeParse(scanId).success) return apiError("not_found");

  const { data, error } = await supabase
    .from("scans")
    .select(SCAN_SELECT)
    .eq("id", scanId)
    .order("created_at", { referencedTable: "test_cases", ascending: true })
    .order("created_at", { referencedTable: "scan_artifacts", ascending: true })
    .maybeSingle();

  if (error) {
    logApiError(route, "internal_error", error.code);
    return apiError("internal_error");
  }
  if (!data) return apiError("not_found");

  const { test_cases, scan_artifacts, ...scan } = data;
  return jsonResponse({ scan, test_cases, artifacts: scan_artifacts });
}
