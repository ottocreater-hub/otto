import type { ScanStatus } from "@/lib/ui/labels";

export const PROGRESS_STEPS = [
  { status: "queued" },
  { status: "validating" },
  { status: "running" },
  { status: "analyzing" },
] as const satisfies readonly { status: ScanStatus }[];

export type StepState = "done" | "current" | "todo";

/** Estado de cada etapa da trilha para o status atual (spec 05 §2.1). */
export function stepStates(status: ScanStatus): StepState[] {
  const current = PROGRESS_STEPS.findIndex((s) => s.status === status);
  return PROGRESS_STEPS.map((_, i) => (i < current ? "done" : i === current ? "current" : "todo"));
}

/** Quanto tempo mostrar no cronômetro: de `started_at` (ou de `created_at` enquanto na fila) até agora. */
export function elapsedSeconds(
  scan: { started_at: string | null; created_at: string },
  now: number,
): number {
  const from = new Date(scan.started_at ?? scan.created_at).getTime();
  return Math.max(0, Math.floor((now - from) / 1000));
}
