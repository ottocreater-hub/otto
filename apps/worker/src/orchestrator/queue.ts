import type { Json, ScanErrorCode } from "@dino/shared";

import type { Db, ScanRow } from "./db";

/**
 * Fila e estado dos scans (plano 5.2 e B2). Tudo passa pelas RPCs do banco e por `update` filtrado
 * por `id` E `locked_by = WORKER_ID`: quem perdeu o lease não consegue sobrescrever o scan de outro worker.
 */

export interface ScanStore {
  /** Marca como `failed/worker_lost` (ou `cancelled`) os scans com lease vencido e tentativas esgotadas. */
  sweep(): Promise<number>;
  claim(workerId: string, leaseSeconds: number): Promise<ScanRow | null>;
  /** `false` se o lock foi perdido OU se o cancelamento foi pedido. */
  extendLease(scanId: string, workerId: string, leaseSeconds: number): Promise<boolean>;
  /** Cancelamento pedido pelo usuário? */
  isCancelRequested(scanId: string): Promise<boolean>;
  markRunning(scanId: string, workerId: string): Promise<boolean>;
  finalize(scanId: string, workerId: string, patch: FinalPatch): Promise<boolean>;
  insertTestCase(row: TestCaseInsert): Promise<void>;
  insertArtifact(row: ArtifactInsert): Promise<string>;
  /** Apaga o que uma tentativa anterior (que perdeu o lease) deixou para este scan. */
  clearPreviousAttempt(scanId: string): Promise<string[]>;
}

export interface FinalPatch {
  status: "completed" | "failed" | "cancelled";
  errorCode: ScanErrorCode | null;
  errorMessage: string | null;
  summary: Json | null;
}

export interface TestCaseInsert {
  scan_id: string;
  user_id: string;
  category: "navigation";
  name: string;
  status: "passed" | "failed" | "skipped" | "inconclusive";
  expected: string;
  observed: string;
  evidence: NonNullable<Json>;
}

export interface ArtifactInsert {
  scan_id: string;
  user_id: string;
  artifact_type: "screenshot";
  storage_path: string;
  content_type: "image/png";
  size_bytes: number;
  metadata: NonNullable<Json>;
}

export class StoreError extends Error {
  readonly code: string;
  constructor(operation: string, code: string | undefined) {
    // Nunca a mensagem do banco: pode trazer valores de colunas.
    super(`falha em ${operation}`);
    this.name = "StoreError";
    this.code = code && /^[A-Za-z0-9_.:-]{1,32}$/.test(code) ? code : "unknown";
  }
}

export function createScanStore(db: Db): ScanStore {
  return {
    async sweep() {
      const { data, error } = await db.rpc("sweep_stale_scans");
      if (error) throw new StoreError("sweep_stale_scans", error.code);
      return typeof data === "number" ? data : 0;
    },

    async claim(workerId, leaseSeconds) {
      const { data, error } = await db.rpc("claim_next_scan", {
        p_worker_id: workerId,
        p_lease_seconds: leaseSeconds,
      });
      if (error) throw new StoreError("claim_next_scan", error.code);
      return data?.[0] ?? null;
    },

    async extendLease(scanId, workerId, leaseSeconds) {
      const { data, error } = await db.rpc("extend_scan_lease", {
        p_scan_id: scanId,
        p_worker_id: workerId,
        p_lease_seconds: leaseSeconds,
      });
      if (error) throw new StoreError("extend_scan_lease", error.code);
      return data === true;
    },

    async isCancelRequested(scanId) {
      const { data, error } = await db
        .from("scans")
        .select("cancel_requested_at")
        .eq("id", scanId)
        .maybeSingle();
      if (error) throw new StoreError("ler cancelamento", error.code);
      return data?.cancel_requested_at != null;
    },

    async markRunning(scanId, workerId) {
      const { data, error } = await db
        .from("scans")
        .update({ status: "running", started_at: new Date().toISOString() })
        .eq("id", scanId)
        .eq("locked_by", workerId)
        .select("id");
      if (error) throw new StoreError("marcar running", error.code);
      return (data?.length ?? 0) === 1;
    },

    async finalize(scanId, workerId, patch) {
      const { data, error } = await db
        .from("scans")
        .update({
          status: patch.status,
          error_code: patch.errorCode,
          error_message: patch.errorMessage,
          summary: patch.summary,
          finished_at: new Date().toISOString(),
          locked_by: null,
          lease_expires_at: null,
        })
        .eq("id", scanId)
        .eq("locked_by", workerId)
        .select("id");
      if (error) throw new StoreError("finalizar scan", error.code);
      return (data?.length ?? 0) === 1;
    },

    async insertTestCase(row) {
      const { error } = await db.from("test_cases").insert(row);
      if (error) throw new StoreError("inserir test_case", error.code);
    },

    async insertArtifact(row) {
      const { data, error } = await db.from("scan_artifacts").insert(row).select("id").single();
      if (error) throw new StoreError("inserir scan_artifact", error.code);
      return data.id;
    },

    async clearPreviousAttempt(scanId) {
      const { data: artifacts, error: readError } = await db
        .from("scan_artifacts")
        .select("storage_path")
        .eq("scan_id", scanId);
      if (readError) throw new StoreError("ler artefatos anteriores", readError.code);
      const paths = (artifacts ?? []).map((a) => a.storage_path);

      const { error: tcError } = await db.from("test_cases").delete().eq("scan_id", scanId);
      if (tcError) throw new StoreError("limpar test_cases", tcError.code);
      const { error: arError } = await db.from("scan_artifacts").delete().eq("scan_id", scanId);
      if (arError) throw new StoreError("limpar scan_artifacts", arError.code);
      return paths;
    },
  };
}
