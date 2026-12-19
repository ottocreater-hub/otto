/**
 * Contrato de `test_cases.evidence` e `scans.summary` (plano da Semana 1, seções 5.4 e 7.9-2).
 * O orchestrator grava; a web lê (com parser tolerante em `apps/web/src/lib/scan/evidence.ts`).
 * Seguro para o browser (só zod, sem módulos de Node).
 *
 * Regras do contrato:
 * - todo texto passou por `redactText`; toda URL por `redactUrl`; nunca cabeçalho, cookie nem corpo;
 * - valor desconhecido é `null`, nunca inventado;
 * - `at_ms` é inteiro em milissegundos desde o início da navegação;
 * - listas têm teto; quando algo foi cortado, o flag correspondente em `truncated` é `true`.
 */
import { z } from "zod";

export const EVIDENCE_LIMITS = {
  console: 50,
  pageErrors: 20,
  failedRequests: 50,
  errorResponses: 50,
  redirectChain: 10,
  consoleText: 500,
  pageErrorMessage: 500,
  pageErrorName: 100,
  failure: 200,
  pageTitle: 200,
  url: 2048,
  artifactIds: 10,
} as const;

const atMs = z.number().int().min(0).max(86_400_000);
const url = z.string().min(1).max(EVIDENCE_LIMITS.url);
const resourceType = z.string().min(1).max(40).nullable();

export const consoleEntrySchema = z.object({
  level: z.enum(["error", "warning"]),
  text: z.string().max(EVIDENCE_LIMITS.consoleText),
  source_url: url.nullable(),
  line: z.number().int().min(0).nullable(),
  column: z.number().int().min(0).nullable(),
  at_ms: atMs,
});

export const pageErrorEntrySchema = z.object({
  name: z.string().max(EVIDENCE_LIMITS.pageErrorName).nullable(),
  message: z.string().max(EVIDENCE_LIMITS.pageErrorMessage),
  at_ms: atMs,
});

export const failedRequestSchema = z.object({
  method: z.string().min(1).max(16),
  url,
  resource_type: resourceType,
  failure: z.string().max(EVIDENCE_LIMITS.failure),
  /** `true` só quando o egress-proxy registrou a negação desse host e porta (plano 7.4 D-5). */
  blocked_by_policy: z.boolean(),
  at_ms: atMs,
});

export const errorResponseSchema = z.object({
  method: z.string().min(1).max(16),
  url,
  resource_type: resourceType,
  status: z.number().int().min(400).max(599),
  at_ms: atMs,
});

export const redirectHopSchema = z.object({
  status: z.number().int().min(300).max(399),
  url,
});

export const initialLoadEvidenceSchema = z.object({
  final_url: url.nullable(),
  http_status: z.number().int().min(100).max(599).nullable(),
  redirect_chain: z.array(redirectHopSchema).max(EVIDENCE_LIMITS.redirectChain),
  timing_ms: z.object({
    domcontentloaded: z.number().int().min(0).nullable(),
    load: z.number().int().min(0).nullable(),
  }),
  page_title: z.string().max(EVIDENCE_LIMITS.pageTitle).nullable(),
  console: z.array(consoleEntrySchema).max(EVIDENCE_LIMITS.console),
  page_errors: z.array(pageErrorEntrySchema).max(EVIDENCE_LIMITS.pageErrors),
  failed_requests: z.array(failedRequestSchema).max(EVIDENCE_LIMITS.failedRequests),
  error_responses: z.array(errorResponseSchema).max(EVIDENCE_LIMITS.errorResponses),
  truncated: z.object({
    console: z.boolean(),
    page_errors: z.boolean(),
    failed_requests: z.boolean(),
    error_responses: z.boolean(),
  }),
  /** IDs de `scan_artifacts` (screenshot). */
  artifact_ids: z.array(z.uuid()).max(EVIDENCE_LIMITS.artifactIds),
  /** `true` só quando o documento principal foi negado pelo egress-proxy E há registro da negação. */
  blocked_by_policy: z.boolean(),
  /** Motivo curto e estável quando o resultado é inconclusivo (nunca texto de exceção). */
  inconclusive_reason: z.string().max(64).nullable(),
});

export type ConsoleEntryEvidence = z.infer<typeof consoleEntrySchema>;
export type PageErrorEvidence = z.infer<typeof pageErrorEntrySchema>;
export type FailedRequestEvidence = z.infer<typeof failedRequestSchema>;
export type ErrorResponseEvidence = z.infer<typeof errorResponseSchema>;
export type RedirectHopEvidence = z.infer<typeof redirectHopSchema>;
export type InitialLoadEvidence = z.infer<typeof initialLoadEvidenceSchema>;

export const scanSummarySchema = z.object({
  checks_run: z.number().int().min(0).max(100),
  checks_skipped: z
    .array(z.object({ check: z.string().min(1).max(64), reason: z.string().min(1).max(200) }))
    .max(50),
  viewports: z.array(z.enum(["desktop", "tablet", "mobile"])).max(3),
  duration_ms: z.number().int().min(0).nullable(),
  /** Quantas requisições o egress-proxy negou (subrecursos e documento principal). */
  blocked_requests: z.number().int().min(0),
});

export type ScanSummary = z.infer<typeof scanSummarySchema>;

/**
 * Checks que a semana 1 ainda não executa; aparecem em "What Dino didn't test".
 * O campo `check` já é o nome de exibição (a web mostra o texto como está), igual a `SCOPE_CHECKS` da web.
 */
export const SKIPPED_CHECKS_WEEK_1 = [
  "Links to other pages",
  "Sign up & login",
  "Forms",
  "Mobile layout",
  "Usability",
] as const;
export const SKIPPED_REASON_NOT_AVAILABLE = "Not available yet";

/** Nomes estáveis do teste da semana 1. */
export const INITIAL_LOAD_TEST = {
  category: "navigation",
  name: "initial_load",
} as const;
