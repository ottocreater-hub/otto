import { describe, expect, it, vi } from "vitest";
import { createReminderCheck, DECIDE_LOCK, VISIBLE_LOCK, type CheckDeps } from "./engine";
import { publishInstant, type Reminder, type ReminderCard } from "./schedule";

const card: ReminderCard = {
  id: "c1",
  title: "Vídeo",
  platform: "youtube",
  status: "editing",
  scheduled_date: "2027-01-10",
  scheduled_time: "18:00",
};
const NOW = publishInstant("2027-01-10", "17:45") as number;

/** O armazenamento e as travas que duas abas do mesmo navegador dividem. */
function browser() {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
  const visible: LockInfo[] = [];
  let chain = Promise.resolve<unknown>(undefined);
  const locks = {
    request: (_name: string, task: () => unknown) => (chain = chain.then(() => task())),
    query: async () => ({ held: visible }),
  } as unknown as CheckDeps["locks"];
  return { storage, locks, visible };
}

function tab(shared: ReturnType<typeof browser>, over: Partial<CheckDeps> = {}) {
  const notified: Reminder[] = [];
  const fetchCards = vi.fn(async (): Promise<ReminderCard[] | null> => [card]);
  const check = createReminderCheck({
    cards: () => [card],
    preference: () => ({ on: true, offset: 30 }),
    now: () => NOW,
    fetchCards,
    storage: shared.storage,
    locks: shared.locks,
    hidden: () => false,
    notify: (reminder) => notified.push(reminder),
    ...over,
  });
  return { check, notified, fetchCards };
}

describe("conferência do lembrete", () => {
  it("duas abas, um aviso só", async () => {
    const shared = browser();
    const first = tab(shared);
    const second = tab(shared);
    await Promise.all([first.check(), second.check()]);
    await first.check();
    await second.check();
    expect(first.notified.length + second.notified.length).toBe(1);
  });

  it("a aba escondida deixa o aviso para a aba que está na frente", async () => {
    const shared = browser();
    const hidden = tab(shared, { hidden: () => true });
    shared.visible.push({ name: VISIBLE_LOCK, mode: "shared" });
    await hidden.check();
    expect(hidden.notified).toEqual([]);
    shared.visible.length = 0;
    shared.visible.push({ name: DECIDE_LOCK, mode: "exclusive" });
    await hidden.check();
    expect(hidden.notified).toHaveLength(1);
  });

  it("relê o cartão antes de avisar: publicado, apagado ou remarcado em outro aparelho não avisa", async () => {
    for (const fresh of [
      [{ ...card, status: "published" as const }],
      [],
      [{ ...card, scheduled_time: "21:00" }],
    ]) {
      const one = tab(browser(), { fetchCards: async () => fresh });
      await one.check();
      expect(one.notified).toEqual([]);
    }
  });

  it("sem internet, avisa com o que está na tela", async () => {
    for (const fetchCards of [async () => null, () => Promise.reject(new Error("offline"))]) {
      const one = tab(browser(), { fetchCards });
      await one.check();
      expect(one.notified).toHaveLength(1);
    }
  });

  it("nada para avisar: não busca nada", async () => {
    const one = tab(browser(), { preference: () => ({ on: false, offset: 30 }) });
    await one.check();
    expect(one.fetchCards).not.toHaveBeenCalled();
  });

  it("sem armazenamento nem travas, a aba não repete o aviso", async () => {
    const broken = () => {
      throw new Error("bloqueado");
    };
    const one = tab(browser(), {
      storage: { getItem: broken, setItem: broken },
      locks: undefined,
    });
    await one.check();
    await one.check();
    expect(one.notified).toHaveLength(1);
  });
});
