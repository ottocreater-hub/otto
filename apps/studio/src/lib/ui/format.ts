import { diffDays } from "@/lib/cards/calendar";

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

/** Data curta de um cartão, sem "de" nem ponto: "22 dez". */
export function formatCardDate(ymd: string, locale: string): string {
  return formatShortDate(ymd, locale).replace(" de ", " ").replace(/\.$/, "");
}

/** Data num campo do cartão: "Hoje, 22 dez", "Sábado, 26 dez"; com o ano quando é outro. */
export function formatFieldDate(ymd: string, today: string, locale: string): string {
  const days = diffDays(today, ymd);
  const day =
    days === 0 || days === 1
      ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day")
      : new Intl.DateTimeFormat(locale, { weekday: "long" }).format(localDate(ymd));
  const date =
    ymd.slice(0, 4) === today.slice(0, 4)
      ? formatCardDate(ymd, locale)
      : new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" })
          .format(localDate(ymd))
          .replaceAll(" de ", " ")
          .replace(".", "");
  return `${upperFirst(day, locale)}, ${date}`;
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

/** Título do calendário: mês e ano separados, para o ano sair em cinza ("Dezembro 2026"). */
export function monthTitle(ymd: string, locale: string): { month: string; year: string } {
  const date = localDate(ymd);
  const month = new Intl.DateTimeFormat(locale, { month: "long" }).format(date);
  return { month: upperFirst(month, locale), year: String(date.getFullYear()) };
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
