/**
 * O que avisar e quando. Puro: recebe os cartões, o relógio, a escolha da pessoa e o que já foi avisado.
 * `scheduled_date` e `scheduled_time` são o relógio da pessoa, sem fuso: o instante é montado no fuso do aparelho.
 */
import type { ContentCard } from "@/lib/cards/model";

export const OFFSETS = [0, 30, 60] as const;
export type ReminderOffset = (typeof OFFSETS)[number];
export const DEFAULT_OFFSET: ReminderOffset = 30;

export type ReminderPreference = { on: boolean; offset: ReminderOffset };

/** Depois da hora de publicar o lembrete ainda vale por 15 min: quem acorda o computador depois não recebe avisos velhos. */
export const LATE_MS = 15 * 60_000;
/** Por quanto tempo o aparelho lembra o que já avisou. */
export const SENT_TTL_MS = 2 * 24 * 60 * 60_000;

export type ReminderCard = Pick<
  ContentCard,
  "id" | "title" | "platform" | "status" | "scheduled_date" | "scheduled_time"
>;

export type Reminder = {
  /** `cartão|dia|hora|antecedência`: remarcou, avisa de novo. */
  key: string;
  card: ReminderCard;
  time: string;
  /** Instante de publicar, no fuso do aparelho. */
  publishAt: number;
};

/** `key → quando foi avisado`. */
export type SentReminders = Readonly<Record<string, number>>;

/** `YYYY-MM-DD` + `HH:MM` no relógio do aparelho. No horário de verão, a hora que não existe anda para a frente. */
export function publishInstant(date: string, time: string): number | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!day || !clock) return null;
  return new Date(
    Number(day[1]),
    Number(day[2]) - 1,
    Number(day[3]),
    Number(clock[1]),
    Number(clock[2]),
  ).getTime();
}

export function dueReminders(
  cards: readonly ReminderCard[],
  now: number,
  preference: ReminderPreference,
  sent: SentReminders,
): Reminder[] {
  if (!preference.on) return [];
  const due: Reminder[] = [];
  for (const card of cards) {
    const { scheduled_date: date, scheduled_time: time } = card;
    if (card.status === "published" || !date || !time) continue;
    const publishAt = publishInstant(date, time);
    if (publishAt === null) continue;
    if (now < publishAt - preference.offset * 60_000 || now > publishAt + LATE_MS) continue;
    const key = `${card.id}|${date}|${time}|${preference.offset}`;
    if (key in sent) continue;
    due.push({ key, card, time, publishAt });
  }
  return due.sort((a, b) => a.publishAt - b.publishAt || a.card.id.localeCompare(b.card.id));
}

/** Aviso que já não vale: o cartão sumiu, foi publicado ou mudou de dia ou hora. */
export function isStale(reminder: Reminder, cards: readonly ReminderCard[]): boolean {
  const card = cards.find((c) => c.id === reminder.card.id);
  if (!card || card.status === "published") return true;
  const [, date, time] = reminder.key.split("|");
  return card.scheduled_date !== date || card.scheduled_time !== time;
}

/** Lê o que foi guardado, ignora o que estiver estragado e esquece o que tem mais de 2 dias. */
export function parseSent(raw: string | null, now: number): Record<string, number> {
  const sent: Record<string, number> = {};
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (typeof value !== "object" || value === null) return sent;
    const { v, keys } = value as { v?: unknown; keys?: unknown };
    if (v !== 1 || typeof keys !== "object" || keys === null) return sent;
    for (const [key, at] of Object.entries(keys)) {
      if (typeof at === "number" && now - at < SENT_TTL_MS) sent[key] = at;
    }
  } catch {
    /* texto que não é JSON: começa vazio */
  }
  return sent;
}

export const serializeSent = (sent: SentReminders): string => JSON.stringify({ v: 1, keys: sent });
