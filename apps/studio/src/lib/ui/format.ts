/**
 * Formatação de dia do calendário. `YYYY-MM-DD` vira uma data LOCAL (ano, mês, dia): nunca
 * `new Date("YYYY-MM-DD")`, que lê como UTC e mostra o dia anterior no Brasil.
 */
export function localDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/**
 * Põe só a PRIMEIRA letra em maiúscula. O CSS `capitalize` maiúscula toda palavra e quebra
 * "dezembro de 2026" em pt e es ("Dezembro De 2026"): as preposições têm de ficar minúsculas.
 */
export function upperFirst(text: string, locale: string): string {
  const first = text.charAt(0);
  return first.toLocaleUpperCase(locale) + text.slice(1);
}

export function formatShortDate(ymd: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(localDate(ymd));
}

export function formatLongDate(ymd: string, locale: string): string {
  const text = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(localDate(ymd));
  return upperFirst(text, locale);
}

export function formatWeekday(ymd: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(localDate(ymd));
}

export function formatMonthYear(ymd: string, locale: string): string {
  const text = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    localDate(ymd),
  );
  return upperFirst(text, locale);
}

export function formatRange(startYmd: string, endYmd: string, locale: string): string {
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  const year = new Intl.DateTimeFormat(locale, { year: "numeric" }).format(localDate(endYmd));
  return `${fmt.format(localDate(startYmd))} – ${fmt.format(localDate(endYmd))}, ${year}`;
}

/** Tempo relativo curto ("há 2 min") a partir de um instante ISO. */
export function formatRelative(iso: string, locale: string, now: number = Date.now()): string {
  const diff = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff / 1), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}
