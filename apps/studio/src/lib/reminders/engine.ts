/**
 * Uma conferência do lembrete. Várias abas rodam a mesma conta: a trava deixa uma decidir por vez e o que já foi
 * avisado fica guardado no aparelho, então sai um aviso só.
 */
import {
  dueReminders,
  parseSent,
  serializeSent,
  type Reminder,
  type ReminderCard,
  type ReminderPreference,
} from "./schedule";

export const SENT_KEY = "otto.reminders.sent";
export const DECIDE_LOCK = "otto.reminders";
/** Trava compartilhada que cada aba visível segura. Aba escondida deixa o aviso para quem está na frente. */
export const VISIBLE_LOCK = "otto.reminders.visible";

export type CheckDeps = {
  cards: () => readonly ReminderCard[];
  preference: () => ReminderPreference;
  now: () => number;
  /** Relê estes cartões no banco logo antes de avisar. `null`: não deu (sem internet), vale o que está na tela. */
  fetchCards: (ids: string[]) => Promise<readonly ReminderCard[] | null>;
  storage: Pick<Storage, "getItem" | "setItem">;
  locks: Pick<LockManager, "request" | "query"> | undefined;
  hidden: () => boolean;
  notify: (reminder: Reminder) => void;
};

/** Devolve o que já saiu nesta aba: se o armazenamento falhar, ela ainda não repete. */
export function createReminderCheck(deps: CheckDeps): () => Promise<void> {
  const mine: Record<string, number> = {};

  const readSent = (now: number) => {
    let raw: string | null = null;
    try {
      raw = deps.storage.getItem(SENT_KEY);
    } catch {
      /* sem armazenamento: vale a memória da aba */
    }
    return { ...parseSent(raw, now), ...mine };
  };
  const due = (cards: readonly ReminderCard[], now: number) =>
    dueReminders(cards, now, deps.preference(), readSent(now));

  async function decide(): Promise<void> {
    const first = due(deps.cards(), deps.now());
    if (first.length === 0) return;
    const ids = first.map((r) => r.card.id);
    const fresh = await deps.fetchCards(ids).catch(() => null);
    const now = deps.now();
    const ready = due(fresh ?? first.map((r) => r.card), now);
    if (ready.length === 0) return;
    const sent = readSent(now);
    for (const reminder of ready) sent[reminder.key] = mine[reminder.key] = now;
    try {
      deps.storage.setItem(SENT_KEY, serializeSent(sent));
    } catch {
      /* idem */
    }
    for (const reminder of ready) deps.notify(reminder);
  }

  let running = false;
  return async function check(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const { locks } = deps;
      if (!locks) return await decide();
      if (deps.hidden()) {
        const { held = [] } = await locks.query();
        if (held.some((lock) => lock.name === VISIBLE_LOCK)) return;
      }
      await locks.request(DECIDE_LOCK, decide);
    } finally {
      running = false;
    }
  };
}
