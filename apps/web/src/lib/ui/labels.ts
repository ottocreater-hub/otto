import {
  CircleAlert,
  CircleCheck,
  CircleCheckBig,
  CircleMinus,
  CircleSlash,
  CircleX,
  Compass,
  Eye,
  Info,
  KeyRound,
  MessageCircle,
  MousePointerClick,
  OctagonAlert,
  Smartphone,
  Sparkles,
  Terminal,
  TextCursorInput,
  TriangleAlert,
  Unplug,
  type LucideIcon,
} from "lucide-react";
import { API_ERROR_CODES, type ApiErrorCode } from "@dino/shared";
import type { MascotPose } from "@/components/brand/dino-mascot";

/**
 * Mapas únicos de cor, ícone, ordem e pose (spec 00-fundacao, seção 5).
 * Os TEXTOS (rótulos, frases, tooltips) ficam em messages/*.json, em `common.*`:
 * scanStatus, testStatus, severity, category, findingStatus, findingSource, confidence.
 */

export type BadgeTone =
  | "critical"
  | "high"
  | "medium"
  | "low"
  | "info"
  | "passed"
  | "skipped"
  | "inconclusive"
  | "neutral"
  | "outline";

// ---- 5.1 Status do scan -------------------------------------------------------------

export type ScanStatus =
  "queued" | "validating" | "running" | "analyzing" | "completed" | "failed" | "cancelled";

export const ACTIVE_SCAN_STATUSES: readonly ScanStatus[] = [
  "queued",
  "validating",
  "running",
  "analyzing",
];

export const SCAN_STATUS: Record<
  ScanStatus,
  {
    tone: BadgeTone;
    /** `null` = Spinner (estados em andamento). */
    icon: LucideIcon | null;
    pose: MascotPose | null;
  }
> = {
  queued: {
    tone: "neutral",
    icon: null,
    pose: "scanning",
  },
  validating: {
    tone: "neutral",
    icon: null,
    pose: "scanning",
  },
  running: {
    tone: "neutral",
    icon: null,
    pose: "scanning",
  },
  analyzing: {
    tone: "neutral",
    icon: null,
    pose: "scanning",
  },
  completed: {
    tone: "outline",
    icon: CircleCheckBig,
    pose: null, // depende do resultado (spec 06)
  },
  failed: {
    tone: "inconclusive",
    icon: Unplug,
    pose: "couldnt-test",
  },
  cancelled: {
    tone: "skipped",
    icon: CircleSlash,
    pose: null,
  },
};

// ---- 5.2 Status do check ------------------------------------------------------------

export type TestStatus = "passed" | "failed" | "skipped" | "inconclusive";

/** `failed` = o app respondeu com erro (vermelho). `inconclusive` = o Dino não conseguiu (roxo). */
export const TEST_STATUS: Record<TestStatus, { tone: BadgeTone; icon: LucideIcon }> = {
  passed: { tone: "passed", icon: CircleCheck },
  failed: { tone: "critical", icon: CircleX },
  skipped: { tone: "skipped", icon: CircleMinus },
  inconclusive: { tone: "inconclusive", icon: Unplug },
};

// ---- 5.3 Severidade -----------------------------------------------------------------

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export const SEVERITY: Record<Severity, { tone: BadgeTone; icon: LucideIcon; order: number }> = {
  critical: { tone: "critical", icon: OctagonAlert, order: 1 },
  high: { tone: "high", icon: TriangleAlert, order: 2 },
  medium: { tone: "medium", icon: CircleAlert, order: 3 },
  low: { tone: "low", icon: Info, order: 4 },
  info: { tone: "info", icon: MessageCircle, order: 5 },
};

// ---- 5.4 Categoria ------------------------------------------------------------------

export type TestCategory = "navigation" | "auth" | "form" | "responsive" | "ux" | "console_network";

export const CATEGORY: Record<TestCategory, { icon: LucideIcon }> = {
  navigation: { icon: Compass },
  auth: { icon: KeyRound },
  form: { icon: TextCursorInput },
  responsive: { icon: Smartphone },
  ux: { icon: MousePointerClick },
  console_network: { icon: Terminal },
};

// ---- 5.5 Status do achado, origem e confiança ----------------------------------------

export type FindingStatus = "new" | "resolved" | "ignored" | "unconfirmed";

/** `null` = sem selo (achado novo). */
export const FINDING_STATUS: Record<FindingStatus, { tone: BadgeTone } | null> = {
  new: null,
  resolved: { tone: "passed" },
  ignored: { tone: "skipped" },
  unconfirmed: { tone: "outline" },
};

export type FindingSource = "rule" | "ai";

export const FINDING_SOURCE: Record<FindingSource, { icon: LucideIcon }> = {
  rule: { icon: Eye },
  ai: { icon: Sparkles },
};

export type ConfidenceLevel = "high" | "medium" | "low";

export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.8) return "high";
  if (confidence >= 0.5) return "medium";
  return "low";
}

// ---- 5.6 Erros da API -> mensagem ---------------------------------------------------

/**
 * Todo código de `@dino/shared` (`API_ERROR_CODES`) mais `network_error` (falha de rede no browser) tem
 * texto em `errors.api.<code>`. Um código desconhecido cai em `internal_error`. O texto nunca vem do servidor.
 */
export type ApiErrorKey = ApiErrorCode | "network_error";

export const API_ERROR_KEYS: readonly ApiErrorKey[] = [...API_ERROR_CODES, "network_error"];

export function apiErrorKey(code: string | null | undefined): ApiErrorKey {
  return (API_ERROR_KEYS as readonly string[]).includes(code ?? "")
    ? (code as ApiErrorKey)
    : "internal_error";
}
