/**
 * Leitura de `test_cases.evidence` e `scans.summary` (jsonb) pelo contrato de `@dino/shared/evidence`
 * (plano da semana 1, seções 5.4 e 7.9-2). O orchestrator grava com o mesmo schema.
 * Se o jsonb não bate com o contrato (linha antiga, corrompida ou de outra versão), devolve a evidência
 * vazia: a UI mostra "—", nunca um valor inventado. Todo texto é renderizado como texto puro.
 */
import { isInconclusiveReason, type InconclusiveReason, type Json } from "@dino/shared";
import {
  initialLoadEvidenceSchema,
  scanSummarySchema,
  type InitialLoadEvidence as InitialLoadEvidenceRow,
  type ScanSummary as ScanSummaryRow,
} from "@dino/shared/evidence";

export type ConsoleEntry = {
  level: "error" | "warning" | null;
  text: string | null;
  sourceUrl: string | null;
  atMs: number | null;
};
export type PageErrorEntry = { name: string | null; message: string | null; atMs: number | null };
export type NetworkEntry = {
  method: string | null;
  url: string | null;
  /** Status HTTP (error_responses). */
  status: number | null;
  /** Motivo da falha (failed_requests). */
  failure: string | null;
  blockedByPolicy: boolean;
  atMs: number | null;
};
export type RedirectHop = { status: number | null; url: string | null };

export type InitialLoadEvidence = {
  finalUrl: string | null;
  httpStatus: number | null;
  redirectChain: RedirectHop[];
  domContentLoadedMs: number | null;
  loadMs: number | null;
  pageTitle: string | null;
  console: ConsoleEntry[];
  pageErrors: PageErrorEntry[];
  network: NetworkEntry[];
  truncated: { console: boolean; pageErrors: boolean; network: boolean };
  blockedByPolicy: boolean;
  /** Código do motivo quando o resultado é inconclusivo; a frase vem de `report.inconclusive.<código>`. */
  inconclusiveReason: InconclusiveReason | null;
  artifactIds: string[];
};

const EMPTY_EVIDENCE: InitialLoadEvidence = {
  finalUrl: null,
  httpStatus: null,
  redirectChain: [],
  domContentLoadedMs: null,
  loadMs: null,
  pageTitle: null,
  console: [],
  pageErrors: [],
  network: [],
  truncated: { console: false, pageErrors: false, network: false },
  blockedByPolicy: false,
  inconclusiveReason: null,
  artifactIds: [],
};

function toView(e: InitialLoadEvidenceRow): InitialLoadEvidence {
  const failed: NetworkEntry[] = e.failed_requests.map((r) => ({
    method: r.method,
    url: r.url,
    status: null,
    failure: r.failure || null,
    blockedByPolicy: r.blocked_by_policy,
    atMs: r.at_ms,
  }));
  const errors: NetworkEntry[] = e.error_responses.map((r) => ({
    method: r.method,
    url: r.url,
    status: r.status,
    failure: null,
    blockedByPolicy: false,
    atMs: r.at_ms,
  }));
  // A aba Network junta as duas listas em ordem de at_ms.
  const network = [...failed, ...errors].sort((a, b) => (a.atMs ?? 0) - (b.atMs ?? 0));

  return {
    finalUrl: e.final_url,
    httpStatus: e.http_status,
    redirectChain: e.redirect_chain.map((h) => ({ status: h.status, url: h.url })),
    domContentLoadedMs: e.timing_ms.domcontentloaded,
    loadMs: e.timing_ms.load,
    pageTitle: e.page_title || null,
    console: e.console.map((c) => ({
      level: c.level,
      text: c.text || null,
      sourceUrl: c.source_url,
      atMs: c.at_ms,
    })),
    pageErrors: e.page_errors.map((p) => ({
      name: p.name || null,
      message: p.message || null,
      atMs: p.at_ms,
    })),
    network,
    truncated: {
      console: e.truncated.console,
      pageErrors: e.truncated.page_errors,
      network: e.truncated.failed_requests || e.truncated.error_responses,
    },
    blockedByPolicy: e.blocked_by_policy,
    // Código desconhecido (outra versão do worker) vira o motivo genérico, nunca texto cru.
    inconclusiveReason:
      e.inconclusive_reason === null
        ? null
        : isInconclusiveReason(e.inconclusive_reason)
          ? e.inconclusive_reason
          : "navigation_failed",
    artifactIds: e.artifact_ids,
  };
}

export function parseInitialLoadEvidence(json: Json | null | undefined): InitialLoadEvidence {
  const parsed = initialLoadEvidenceSchema.safeParse(json);
  return parsed.success ? toView(parsed.data) : EMPTY_EVIDENCE;
}

export type ScanSummary = {
  checksRun: number | null;
  checksSkipped: { name: string | null; reason: string | null }[];
  viewports: string[];
  durationMs: number | null;
};

const EMPTY_SUMMARY: ScanSummary = {
  checksRun: null,
  checksSkipped: [],
  viewports: [],
  durationMs: null,
};

function toSummaryView(s: ScanSummaryRow): ScanSummary {
  return {
    checksRun: s.checks_run,
    checksSkipped: s.checks_skipped.map((c) => ({ name: c.check, reason: c.reason })),
    viewports: s.viewports,
    durationMs: s.duration_ms,
  };
}

export function parseScanSummary(json: Json | null | undefined): ScanSummary {
  const parsed = scanSummarySchema.safeParse(json);
  return parsed.success ? toSummaryView(parsed.data) : EMPTY_SUMMARY;
}
