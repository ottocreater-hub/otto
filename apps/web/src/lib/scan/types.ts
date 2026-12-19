import type { Json } from "@dino/shared";
import type { ScanStatus, TestCategory, TestStatus } from "@/lib/ui/labels";

/** Forma que a UI usa para um scan (colunas do `SCAN_SELECT` de `GET /api/scans/[id]`). */
export type ScanView = {
  id: string;
  project_id: string;
  status: ScanStatus;
  target_url: string;
  summary: Json | null;
  error_code: string | null;
  cancel_requested_at: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export type TestCaseView = {
  id: string;
  category: TestCategory;
  name: string;
  status: TestStatus;
  evidence: Json;
};

export type ArtifactView = {
  id: string;
  artifact_type: "screenshot" | "console_log" | "network_log" | "trace";
  content_type: string;
  metadata: Json | null;
};

export type ScanDetail = {
  scan: ScanView;
  test_cases: TestCaseView[];
  artifacts: ArtifactView[];
};

export function isActiveStatus(status: ScanStatus): boolean {
  return (
    status === "queued" || status === "validating" || status === "running" || status === "analyzing"
  );
}
