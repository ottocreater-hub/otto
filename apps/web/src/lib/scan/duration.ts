import { formatDuration } from "@/lib/ui/format";
import type { Locale } from "@/i18n/locales";

/** Duração de um scan terminado ("48s"). `null` se faltar um dos horários. */
export function scanDurationText(
  scan: {
    started_at: string | null;
    finished_at: string | null;
  },
  locale: Locale,
): string | null {
  if (!scan.started_at || !scan.finished_at) return null;
  const ms = new Date(scan.finished_at).getTime() - new Date(scan.started_at).getTime();
  return Number.isFinite(ms) && ms >= 0 ? formatDuration(ms, locale) : null;
}
