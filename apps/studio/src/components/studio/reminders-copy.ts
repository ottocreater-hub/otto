import type { ReminderState } from "@/lib/reminders/notify";

type BoxKey = "needsOpen" | "canMinimize" | "macClose" | "seeOnReturn" | "needsScreen";
type StatusKey =
  "asking" | "system" | "systemMac" | "macFirst" | "blocked" | "oldApp" | "insideOnly";

export type ReminderCopy = {
  /** Frases da caixa, sempre visível. */
  box: BoxKey[];
  /** Parágrafos da linha de estado. */
  status: StatusKey[];
  warning?: boolean;
  /** Há aviso do computador para testar. */
  test?: boolean;
  /** O aplicativo é antigo: oferece baixar o novo. */
  download?: boolean;
};

/**
 * O que o diálogo "Lembretes" diz em cada estado. No app do Mac a tela nunca afirma que o aviso
 * aparece nem que está bloqueado: o sistema não conta para o app.
 */
export const REMINDER_COPY: Record<ReminderState, ReminderCopy> = {
  off: { box: ["needsOpen"], status: [] },
  asking: { box: ["needsOpen"], status: ["asking"] },
  system: { box: ["needsOpen", "canMinimize"], status: ["system"], test: true },
  desktopWin: { box: ["needsOpen", "canMinimize"], status: ["system"], test: true },
  desktopMac: { box: ["needsOpen", "macClose"], status: ["systemMac", "macFirst"], test: true },
  blocked: { box: ["needsOpen", "seeOnReturn"], status: ["blocked"], warning: true },
  oldApp: { box: ["needsOpen", "seeOnReturn"], status: ["oldApp"], download: true },
  insideOnly: { box: ["needsOpen"], status: ["insideOnly"] },
  mobile: { box: ["needsScreen"], status: ["insideOnly"] },
};
