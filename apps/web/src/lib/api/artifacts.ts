import { ResourceIdSchema } from "@dino/shared/schemas";
import { logApiError } from "./log";
import { apiError, jsonResponse } from "./response";
import { requireUser, type CreateClient } from "./session";

export interface ArtifactDeps {
  createClient: CreateClient;
}

export const ARTIFACT_BUCKET = "scan-artifacts";
/** URL assinada: link portador de 300 s, por desenho (plano 7.4-10). */
export const SIGNED_URL_TTL_SECONDS = 300;

/**
 * `GET /api/artifacts/[id]/url`: confere por RLS que o artefato é do usuário e devolve a URL assinada.
 * Alheio ou inexistente: 404. A URL assinada é credencial: não vai para log.
 */
export async function handleArtifactUrl(
  _request: Request,
  deps: ArtifactDeps,
  artifactId: string,
): Promise<Response> {
  const route = "GET /api/artifacts/[id]/url";
  const supabase = await deps.createClient();
  const session = await requireUser(supabase);
  if (!session.ok) return apiError("unauthenticated");

  if (!ResourceIdSchema.safeParse(artifactId).success) return apiError("not_found");

  const { data: artifact, error } = await supabase
    .from("scan_artifacts")
    .select("storage_path, content_type")
    .eq("id", artifactId)
    .maybeSingle();
  if (error) {
    logApiError(route, "internal_error", error.code);
    return apiError("internal_error");
  }
  if (!artifact) return apiError("not_found");

  const signed = await supabase.storage
    .from(ARTIFACT_BUCKET)
    .createSignedUrl(artifact.storage_path, SIGNED_URL_TTL_SECONDS);
  if (signed.error || !signed.data?.signedUrl) {
    // Linha existe, mas o arquivo não (ex.: já apagado pela retenção): do ponto de vista do usuário, não existe.
    logApiError(route, "not_found");
    return apiError("not_found");
  }

  return jsonResponse({
    url: signed.data.signedUrl,
    content_type: artifact.content_type,
    expires_in: SIGNED_URL_TTL_SECONDS,
  });
}
