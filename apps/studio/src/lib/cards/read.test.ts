import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentCard } from "./model";
import { readCards, withUnsaved } from "./read";
import { createSaveQueue } from "./save-queue";
import { createWriteGuard } from "./sync";

const card = (patch: Partial<ContentCard> = {}) =>
  ({ id: "a", title: "Vídeo", hook: "antigo", script: "", ...patch }) as ContentCard;

/** A fila de verdade, um banco de mentira e a tela como o provider a monta. */
function setup() {
  let db = card();
  let rows: ContentCard[] = [db];
  let write: (patch: Partial<ContentCard>) => Promise<ContentCard> = async () => {
    throw new Error("sem rede");
  };
  const queue = createSaveQueue<ContentCard>({
    user: async () => "u",
    read: async () => db,
    write: (_, patch) => write(patch),
  });
  const writes = createWriteGuard();
  queue.observe(rows);
  return {
    queue,
    change: (patch: Partial<ContentCard>) => (db = { ...db, ...patch }),
    onWrite: (next: typeof write) => (write = next),
    reload: (during?: () => unknown) =>
      readCards<ContentCard>({
        async select() {
          const read = [db];
          await during?.();
          return read;
        },
        queue,
        writes,
        loaded: () => true,
        apply: (next) => (rows = next),
      }),
    server: () => rows[0]!,
    screen: () => withUnsaved(rows, queue.snapshot())[0]!,
    saveState: () => queue.snapshot().get("a"),
  };
}

describe("reload contra o que ainda não salvou", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("o texto que não salvou continua na tela e na fila", async () => {
    const s = setup();
    expect(await s.queue.push("a", { hook: "meu texto" }, { retry: true })).toBe(false);
    s.change({ title: "Título novo" });

    await s.reload();

    expect(s.screen()).toMatchObject({ title: "Título novo", hook: "meu texto" });
    expect(s.saveState()).toMatchObject({ stuck: true, unsaved: { hook: "meu texto" } });
    s.queue.close();
  });

  it("um conflito continua parado, com o texto da pessoa e a versão de fora", async () => {
    const s = setup();
    await s.queue.push("a", { hook: "meu texto" }, { retry: true });
    s.change({ hook: "texto do Claude" });

    await s.reload();
    await s.reload();

    expect(s.screen().hook).toBe("meu texto");
    expect(s.saveState()).toMatchObject({
      stuck: true,
      unsaved: { hook: "meu texto" },
      theirs: { hook: "texto do Claude" },
    });
    s.queue.close();
  });

  it("com a gravação no ar, a tela segue com o texto novo", async () => {
    const s = setup();
    s.onWrite(() => new Promise(() => {}));
    void s.queue.push("a", { hook: "meu texto" }, { retry: true });

    await s.reload();

    expect(s.server().hook).toBe("antigo");
    expect(s.screen().hook).toBe("meu texto");
    expect(s.saveState()).toMatchObject({ status: "saving", theirs: {} });
    s.queue.close();
  });

  it("leitura que atravessou uma gravação não entra na tela", async () => {
    const s = setup();
    s.onWrite(async (patch) => s.change(patch));

    const read = await s.reload(() => s.queue.push("a", { hook: "meu texto" }, { retry: true }));

    // devolve o que leu (velho), mas a tela fica com o que a gravação deixou
    expect(read![0]!.hook).toBe("antigo");
    expect(s.saveState()).toMatchObject({ status: "saved", theirs: {} });
    s.queue.close();
  });
});
