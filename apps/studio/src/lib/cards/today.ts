import { addDays, diffDays } from "./calendar";
import { compareTime, type CardStatus, type ContentCard } from "./model";

/**
 * Regras da visão "Hoje". "Hoje" é um dia do calendário (`YYYY-MM-DD`) que quem chama tira do navegador:
 * nada aqui lê o relógio nem o fuso. Cartão sem data fica de fora; cartão publicado nunca aparece.
 */

/** Etapas em que ainda falta gravar: depois delas (edição, publicado) a gravação já passou. */
const PENDING_RECORD: readonly CardStatus[] = ["idea", "script", "recording"];

/** Quantos dias à frente a seção "Próximos dias" olha (de amanhã até hoje + 7). */
export const UPCOMING_DAYS = 7;

export type TodayTag = "record" | "publish";

/** Um cartão em uma tarefa: gravar ou publicar. O mesmo cartão pode ter as duas. */
export type TodayItem = {
  card: ContentCard;
  tag: TodayTag;
  date: string;
  /** Dias de atraso; 0 fora da seção de atrasados. */
  daysLate: number;
};

export type TodayDay = { date: string; items: TodayItem[] };

export type TodaySections = {
  record: TodayItem[];
  publish: TodayItem[];
  overdue: TodayItem[];
  upcoming: TodayDay[];
};

/** A gravação do cartão ainda está por fazer (tem data e a etapa é de antes da edição). */
export function isRecordPending(card: ContentCard): boolean {
  return card.record_date !== null && PENDING_RECORD.includes(card.status);
}

/** A gravação pendente já passou do dia. */
export function isRecordLate(card: ContentCard, today: string): boolean {
  return isRecordPending(card) && (card.record_date as string) < today;
}

/**
 * A próxima ação datada do cartão: a gravação pendente, se não vier depois da publicação; senão a
 * publicação. `late` diz se o dia já passou e a ação continua pendente.
 */
export function nextDate(
  card: ContentCard,
  today: string,
): { kind: "record" | "publish"; date: string; late: boolean } | null {
  const record = isRecordPending(card) ? card.record_date : null;
  const publish = card.scheduled_date;
  if (record && (!publish || record <= publish)) {
    return { kind: "record", date: record, late: record < today };
  }
  if (!publish) return null;
  return { kind: "publish", date: publish, late: publish < today && card.status !== "published" };
}

function item(card: ContentCard, tag: TodayTag, date: string, today: string): TodayItem {
  return { card, tag, date, daysLate: Math.max(0, diffDays(date, today)) };
}

function byTitle(a: TodayItem, b: TodayItem): number {
  return a.card.title.localeCompare(b.card.title) || (a.card.id < b.card.id ? -1 : 1);
}

/** A hora é de publicar: a tarefa de gravar não tem hora. */
const timeOf = (it: TodayItem) => (it.tag === "publish" ? it.card.scheduled_time : null);

function byTime(a: TodayItem, b: TodayItem): number {
  return compareTime(timeOf(a), timeOf(b)) || byTitle(a, b);
}

export function buildToday(cards: readonly ContentCard[], today: string): TodaySections {
  const last = addDays(today, UPCOMING_DAYS);
  const record: TodayItem[] = [];
  const publish: TodayItem[] = [];
  const overdue: TodayItem[] = [];
  const days = new Map<string, TodayItem[]>();

  const later = (it: TodayItem) => {
    const list = days.get(it.date);
    if (list) list.push(it);
    else days.set(it.date, [it]);
  };

  for (const card of cards) {
    if (card.status === "published") continue;
    const rec = card.record_date;
    const pub = card.scheduled_date;

    if (rec !== null) {
      if (rec === today) record.push(item(card, "record", rec, today));
      else if (rec < today) {
        if (PENDING_RECORD.includes(card.status)) overdue.push(item(card, "record", rec, today));
      } else if (rec <= last) later(item(card, "record", rec, today));
    }
    if (pub !== null) {
      if (pub === today) publish.push(item(card, "publish", pub, today));
      else if (pub < today) overdue.push(item(card, "publish", pub, today));
      else if (pub <= last) later(item(card, "publish", pub, today));
    }
  }

  record.sort(byTitle);
  publish.sort(byTime);
  // O mais antigo primeiro; no mesmo dia, gravar antes de publicar; publicar por hora.
  overdue.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (a.tag === b.tag ? 0 : a.tag === "record" ? -1 : 1) ||
      byTime(a, b),
  );
  const upcoming = [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, items]) => ({
      date,
      items: items.sort(
        (a, b) => (a.tag === b.tag ? 0 : a.tag === "record" ? -1 : 1) || byTime(a, b),
      ),
    }));

  return { record, publish, overdue, upcoming };
}

/** Quantas tarefas atrasadas há (para o número do menu). */
export function overdueCount(cards: readonly ContentCard[], today: string): number {
  return buildToday(cards, today).overdue.length;
}
