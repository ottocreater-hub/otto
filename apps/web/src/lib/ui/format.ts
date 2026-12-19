import type { Locale } from "@/i18n/locales";

/**
 * Formatação de datas, números e durações por idioma. Funções puras, sem Date.now() escondido.
 * Datas e números usam `Intl`; só o que `Intl` não cobre (duração curta, "just now") fica numa
 * tabela por idioma aqui, no formato do glossário da Marina (en "2m 14s"; es/pt "2 min 14 s").
 */

const INTL_LOCALE: Record<Locale, string> = { en: "en-US", es: "es", "pt-BR": "pt-BR" };

const JUST_NOW: Record<Locale, string> = {
  en: "just now",
  es: "ahora mismo",
  "pt-BR": "agora mesmo",
};

/** Unidades da duração curta. `sep` separa número e unidade; `gap` separa os pedaços. */
const DURATION_UNITS: Record<Locale, { h: string; m: string; s: string; sep: string }> = {
  en: { h: "h", m: "m", s: "s", sep: "" },
  es: { h: "h", m: "min", s: "s", sep: " " },
  "pt-BR": { h: "h", m: "min", s: "s", sep: " " },
};

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

export function formatRelative(iso: string, locale: Locale, now: Date = new Date()): string {
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "auto" });
  const diffSec = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return JUST_NOW[locale];
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86_400 * 30) return rtf.format(Math.round(diffSec / 86_400), "day");
  return formatDate(iso, locale);
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "short", day: "numeric" }).format(
    new Date(iso),
  );
}

export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** "Today, 14:02" / "Yesterday, 18:20" / "Dec 12, 09:30" (e o equivalente em es e pt-BR). */
export function formatStarted(iso: string, locale: Locale, now: Date = new Date()): string {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "auto" });
  if (days === 0) return `${capitalize(rtf.format(0, "day"))}, ${time}`;
  if (days === 1) return `${capitalize(rtf.format(-1, "day"))}, ${time}`;
  return `${formatDate(iso, locale)}, ${time}`;
}

/** 48 s → "48s" (en) / "48 s"; 62 s → "1m 02s" / "1 min 02 s"; 3700 s → "1h 01m" / "1 h 01 min". */
export function formatDuration(ms: number, locale: Locale): string {
  const u = DURATION_UNITS[locale];
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}${u.sep}${u.s}`;
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, "0");
  if (m < 60) return `${m}${u.sep}${u.m} ${s}${u.sep}${u.s}`;
  const mm = String(m % 60).padStart(2, "0");
  return `${Math.floor(m / 60)}${u.sep}${u.h} ${mm}${u.sep}${u.m}`;
}

/** Cronômetro "m:ss" (igual em todos os idiomas). */
export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** "1.2 s" (en) / "1,2 s" (es, pt-BR). */
export function formatSeconds(ms: number, locale: Locale): string {
  const n = new Intl.NumberFormat(INTL_LOCALE[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ms / 1000);
  return `${n} s`;
}
