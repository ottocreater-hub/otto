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

/** Dia e mês; com o ano quando `today` é de outro ano ("28 de set. de 2027"). */
export function formatShortDate(ymd: string, locale: string, today: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: ymd.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  }).format(localDate(ymd));
}

/** Data curta de um cartão, sem "de" nem ponto: "22 dez", "28 set 2027". */
export function formatCardDate(ymd: string, locale: string, today: string): string {
  return formatShortDate(ymd, locale, today).replaceAll(" de ", " ").replace(".", "");
}

/** A hora (0 a 23) de "HH:MM", para o "às" e o "à" das frases. */
export function hourOf(time: string): number {
  return Number(time.slice(0, 2));
}

/**
 * "HH:MM" no formato do idioma: "18:00", "6:00 PM". `short` tira os minutos zerados do inglês ("6 PM"):
 * no mês o título precisa do espaço.
 */
export function formatTime(time: string, locale: string, { short = false } = {}): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: short && minute === 0 && locale.startsWith("en") ? undefined : "2-digit",
  }).format(new Date(2000, 0, 1, hour, minute));
}

/**
 * Data num campo do cartão: "Hoje, 22 dez", "Sábado, 26 dez"; com o ano quando é outro. `short` abrevia o
 * dia da semana para o celular ("Ter, 29 dez").
 */
export function formatFieldDate(
  ymd: string,
  today: string,
  locale: string,
  { short = false } = {},
): string {
  const days = diffDays(today, ymd);
  const day =
    days === 0 || days === 1
      ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day")
      : new Intl.DateTimeFormat(locale, { weekday: short ? "short" : "long" })
          .format(localDate(ymd))
          .replace(/\.$/, "");
  return `${upperFirst(day, locale)}, ${formatCardDate(ymd, locale, today)}`;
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
