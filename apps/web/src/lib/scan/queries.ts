/**
 * Leituras do app (Server Components). Sempre com o client do usuário: a RLS decide o que ele vê.
 * Recurso de outro usuário ou id malformado = `null` (a página chama `notFound()`).
 */
import { ResourceIdSchema } from "@dino/shared/schemas";
import { createClient } from "@/lib/supabase/server";
import { parseInitialLoadEvidence } from "@/lib/scan/evidence";
import type { ScanDetail, ScanView, TestCaseView } from "@/lib/scan/types";
import type { TestStatus } from "@/lib/ui/labels";

export type ProjectView = { id: string; name: string; base_url: string; created_at: string };

/** Resumo de 1 linha do check "Page loads" (semana 1), para o card e o histórico. */
export type ScanBrief = {
  testStatus: TestStatus | null;
  httpStatus: number | null;
  loadMs: number | null;
  consoleErrors: number;
};

export type ScanWithBrief = ScanView & { brief: ScanBrief | null };

const SCAN_LIST_SELECT =
  "id, project_id, status, target_url, summary, error_code, cancel_requested_at, created_at, started_at, finished_at";

async function attachBriefs(scans: ScanView[]): Promise<ScanWithBrief[]> {
  if (scans.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("test_cases")
    .select("scan_id, status, category, name, evidence")
    .in(
      "scan_id",
      scans.map((s) => s.id),
    );
  const byScan = new Map<string, ScanBrief>();
  for (const row of data ?? []) {
    if (byScan.has(row.scan_id)) continue;
    const ev = parseInitialLoadEvidence(row.evidence);
    byScan.set(row.scan_id, {
      testStatus: row.status,
      httpStatus: ev.httpStatus,
      loadMs: ev.loadMs,
      consoleErrors: ev.console.filter((c) => c.level === "error").length + ev.pageErrors.length,
    });
  }
  return scans.map((s) => ({ ...s, brief: byScan.get(s.id) ?? null }));
}

export async function getDashboardData() {
  const supabase = await createClient();
  const [projectsRes, scansRes] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, base_url, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("scans")
      .select(SCAN_LIST_SELECT)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  if (projectsRes.error || scansRes.error) throw new Error("dashboard_load_failed");

  const scans = scansRes.data as ScanView[];
  const latestByProject = new Map<string, ScanView>();
  for (const scan of scans)
    if (!latestByProject.has(scan.project_id)) latestByProject.set(scan.project_id, scan);
  const withBriefs = await attachBriefs([...latestByProject.values()]);
  const briefByScan = new Map(withBriefs.map((s) => [s.id, s]));

  const projects = (projectsRes.data as ProjectView[]).map((p) => {
    const latest = latestByProject.get(p.id);
    return { project: p, latest: latest ? (briefByScan.get(latest.id) ?? null) : null };
  });
  // Projeto com scan mais recente primeiro; sem scan, por created_at desc.
  projects.sort((a, b) => {
    const ta = a.latest ? new Date(a.latest.created_at).getTime() : null;
    const tb = b.latest ? new Date(b.latest.created_at).getTime() : null;
    if (ta !== null && tb !== null) return tb - ta;
    if (ta !== null) return -1;
    if (tb !== null) return 1;
    return new Date(b.project.created_at).getTime() - new Date(a.project.created_at).getTime();
  });
  const active =
    scans.find((s) => ["queued", "validating", "running", "analyzing"].includes(s.status)) ?? null;
  return { projects, activeScan: active };
}

export async function getActiveScan(): Promise<ScanView | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("scans")
    .select(SCAN_LIST_SELECT)
    .in("status", ["queued", "validating", "running", "analyzing"])
    .limit(1)
    .maybeSingle();
  return (data as ScanView | null) ?? null;
}

export async function getProjectPage(projectId: string, limit: number) {
  if (!ResourceIdSchema.safeParse(projectId).success) return null;
  const supabase = await createClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, base_url, created_at")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new Error("project_load_failed");
  if (!project) return null;

  const { data: scans, error: scansError } = await supabase
    .from("scans")
    .select(SCAN_LIST_SELECT)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (scansError) throw new Error("project_load_failed");
  const hasMore = (scans?.length ?? 0) > limit;
  const page = await attachBriefs((scans ?? []).slice(0, limit) as ScanView[]);
  const active = await getActiveScan();
  return { project: project as ProjectView, scans: page, hasMore, activeScan: active };
}

export async function getScanDetail(scanId: string) {
  if (!ResourceIdSchema.safeParse(scanId).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scans")
    .select(
      `${SCAN_LIST_SELECT}, projects(id, name, base_url), test_cases(id, category, name, status, evidence, created_at), scan_artifacts(id, artifact_type, content_type, metadata, created_at)`,
    )
    .eq("id", scanId)
    .order("created_at", { referencedTable: "test_cases", ascending: true })
    .order("created_at", { referencedTable: "scan_artifacts", ascending: true })
    .maybeSingle();
  if (error) throw new Error("scan_load_failed");
  if (!data) return null;
  const { projects, test_cases, scan_artifacts, ...scan } = data as unknown as ScanView & {
    projects: ProjectView | null;
    test_cases: TestCaseView[];
    scan_artifacts: ScanDetail["artifacts"];
  };
  const active = await getActiveScan();
  return {
    scan: scan as ScanView,
    project: projects,
    testCases: test_cases,
    artifacts: scan_artifacts,
    activeScan: active ? { id: active.id, projectId: active.project_id } : null,
  };
}
