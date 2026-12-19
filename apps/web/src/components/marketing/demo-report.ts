import type { Severity } from "@/lib/ui/labels";

/**
 * Dados do relatório de exemplo da landing. App fictício (`acme-notes.app`); nada aqui vem de scan
 * real nem de cliente. Os números combinam: 4 achados = 1 + 2 + 1 + 0. Os textos (títulos dos
 * achados, prompt) ficam em `messages/*.json`, em `marketing.demo.*`.
 */
export const DEMO_APP = "acme-notes.app";

/** Duração do exemplo em segundos (2m 14s); formatada por idioma na tela. */
export const DEMO_SUMMARY = {
  durationSeconds: 134,
  checks: 38,
  skipped: 3,
} as const;

export const DEMO_COUNTS: { severity: Severity; count: number }[] = [
  { severity: "critical", count: 1 },
  { severity: "high", count: 2 },
  { severity: "medium", count: 1 },
  { severity: "low", count: 0 },
];

export type DemoFindingKey = "finding1" | "finding2" | "finding3" | "finding4";

export const DEMO_FINDINGS: { severity: Severity; titleKey: DemoFindingKey; path: string }[] = [
  { severity: "critical", titleKey: "finding1", path: "/signup" },
  { severity: "high", titleKey: "finding2", path: "/pricing" },
  { severity: "high", titleKey: "finding3", path: "/contact" },
  { severity: "medium", titleKey: "finding4", path: "/" },
];

/** Achado aberto na seção de evidência (o primeiro da lista). */
export const DEMO_FEATURED: { severity: Severity; titleKey: DemoFindingKey } = {
  severity: "critical",
  titleKey: "finding1",
};
