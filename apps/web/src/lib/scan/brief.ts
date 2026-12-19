import type { ScanBrief } from "@/lib/scan/queries";
import { formatSeconds } from "@/lib/ui/format";
import type { Locale } from "@/i18n/locales";

/** Cor da família de status HTTP (spec 06 §3). */
export function httpStatusClass(status: number | null): string {
  if (status === null) return "text-muted-foreground";
  if (status >= 400) return "text-sev-critical-fg";
  if (status >= 200 && status < 300) return "text-status-passed-fg";
  return "text-foreground";
}

export function loadTimeText(brief: ScanBrief, locale: Locale): string | null {
  return brief.loadMs === null ? null : formatSeconds(brief.loadMs, locale);
}
