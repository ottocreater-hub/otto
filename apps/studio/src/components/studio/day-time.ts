import type { CardFields, ContentCard } from "@/lib/cards/model";

export type DayTime = Pick<CardFields, "scheduled_date" | "scheduled_time">;

/** O que o campo de hora aceita e o banco guarda. */
export const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/**
 * Mudar o dia de publicar. Tirar o dia manda dia e hora nulos na MESMA gravação (o banco apagaria a hora
 * de qualquer jeito, e a tela precisa saber). `undo` devolve os dois; só existe quando havia hora a perder.
 */
export function dayChange(
  date: string | null,
  current: DayTime,
): { patch: Partial<DayTime>; undo: DayTime | null } {
  if (date !== null) return { patch: { scheduled_date: date }, undo: null };
  const { scheduled_date, scheduled_time } = current;
  return {
    patch: { scheduled_date: null, scheduled_time: null },
    undo: scheduled_time === null ? null : { scheduled_date, scheduled_time },
  };
}

/** A hora de publicar já passou hoje e o cartão não saiu. A partir de amanhã é "atrasado", não isto. */
export function timePassed(
  card: Pick<ContentCard, "scheduled_date" | "scheduled_time" | "status">,
  today: string,
  now: string,
): boolean {
  return (
    card.status !== "published" &&
    card.scheduled_date === today &&
    card.scheduled_time !== null &&
    card.scheduled_time < now
  );
}
