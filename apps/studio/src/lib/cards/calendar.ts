import { compareTime, type ContentCard } from "./model";

/**
 * Datas do calendário como texto `YYYY-MM-DD`, calculadas em UTC só para somar dias:
 * nada aqui lê o fuso do navegador, então o servidor e o cliente chegam ao mesmo dia.
 */
const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toUtc(date: string): Date {
  if (!isDateString(date)) throw new RangeError(`Data inválida: ${date}`);
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function format(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return format(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** Quantos dias `to` está depois de `from` (negativo se antes). */
export function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** Dia da semana de 0 (domingo) a 6 (sábado). */
export function weekday(date: string): number {
  return toUtc(date).getUTCDay();
}

/** Primeiro dia da semana que contém `date`. `weekStartsOn`: 0 domingo, 1 segunda. */
export function startOfWeek(date: string, weekStartsOn: 0 | 1 = 1): string {
  const diff = (weekday(date) - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}

export function weekDays(date: string, weekStartsOn: 0 | 1 = 1): string[] {
  const start = startOfWeek(date, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(date: string, months: number): string {
  const d = toUtc(startOfMonth(date));
  return format(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)));
}

/** Grade do mês: semanas completas (de 4 a 6 linhas de 7 dias) que cobrem todo o mês. */
export function monthGrid(date: string, weekStartsOn: 0 | 1 = 1): string[][] {
  const first = startOfMonth(date);
  const nextFirst = addMonths(first, 1);
  const lastDay = addDays(nextFirst, -1);
  const weeks: string[][] = [];
  for (let start = startOfWeek(first, weekStartsOn); start <= lastDay; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

export function isSameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

/** Cartões por dia, por hora (sem hora depois). Cartão sem data fica de fora (vai para "sem data" no quadro). */
export function cardsByDate(cards: readonly ContentCard[]): Map<string, ContentCard[]> {
  const byDate = new Map<string, ContentCard[]>();
  for (const card of cards) {
    if (!card.scheduled_date) continue;
    const list = byDate.get(card.scheduled_date);
    if (list) list.push(card);
    else byDate.set(card.scheduled_date, [card]);
  }
  // `sort` é estável: sem hora, fica a ordem em que os cartões chegaram.
  for (const list of byDate.values()) {
    list.sort((a, b) => compareTime(a.scheduled_time, b.scheduled_time));
  }
  return byDate;
}

/** Cartões por dia de gravação (`record_date`). Cartão sem data de gravação fica de fora. */
export function recordsByDate(cards: readonly ContentCard[]): Map<string, ContentCard[]> {
  const byDate = new Map<string, ContentCard[]>();
  for (const card of cards) {
    if (!card.record_date) continue;
    const list = byDate.get(card.record_date);
    if (list) list.push(card);
    else byDate.set(card.record_date, [card]);
  }
  return byDate;
}

/** Hoje no fuso do navegador, como `YYYY-MM-DD` (o servidor não deve chamar isto no prerender). */
export function todayLocal(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
