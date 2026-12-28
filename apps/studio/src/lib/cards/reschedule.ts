import type { CardFields, ContentCard } from "./model";
import type { TodayTag } from "./today";

/**
 * Remarcar tarefas do "Hoje". Gravar muda só `record_date`; publicar muda só `scheduled_date`.
 * As duas tarefas do mesmo cartão viram um pedido só, para uma não desfazer a outra na tela.
 * Mudar de dia mantém a hora. Tirar o dia (`null`) apaga a hora no banco, então o desfazer devolve as duas.
 */
export type DatePatch = Partial<
  Pick<CardFields, "record_date" | "scheduled_date" | "scheduled_time">
>;

type Task = { card: ContentCard; tag: TodayTag };
type Update = (id: string, patch: DatePatch) => Promise<boolean>;
type Change = { id: string; to: DatePatch; from: DatePatch; tasks: number };

const FIELD = { record: "record_date", publish: "scheduled_date" } as const;

function plan(tasks: readonly Task[], date: string | null): Change[] {
  const byCard = new Map<string, Change>();
  for (const { card, tag } of tasks) {
    const change = byCard.get(card.id) ?? { id: card.id, to: {}, from: {}, tasks: 0 };
    change.to[FIELD[tag]] = date;
    change.from[FIELD[tag]] = card[FIELD[tag]];
    if (tag === "publish" && date === null && card.scheduled_time !== null) {
      change.from.scheduled_time = card.scheduled_time;
    }
    change.tasks += 1;
    byCard.set(card.id, change);
  }
  return [...byCard.values()];
}

const total = (changes: readonly Change[]) => changes.reduce((n, c) => n + c.tasks, 0);

export type Rescheduled = {
  /** Tarefas que mudaram de data. */
  moved: number;
  /** Tarefas que não puderam ser remarcadas. */
  failed: number;
  /** Devolve a data original de cada uma que mudou. Retorna quantas não puderam voltar. */
  undo: () => Promise<number>;
};

export async function reschedule(
  tasks: readonly Task[],
  date: string | null,
  update: Update,
): Promise<Rescheduled> {
  const changes = plan(tasks, date);
  const ok = await Promise.all(changes.map((c) => update(c.id, c.to)));
  const done = changes.filter((_, i) => ok[i]);
  return {
    moved: total(done),
    failed: total(changes) - total(done),
    undo: async () => {
      const back = await Promise.all(done.map((c) => update(c.id, c.from)));
      return total(done.filter((_, i) => !back[i]));
    },
  };
}
