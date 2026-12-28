import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWriteGuard, mergeRead, withCreated } from "./sync";

const card = (id: string, title = id) => ({ id, title });
const later = <T>(ms: number, value: T) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

describe("withCreated", () => {
  it("o que a releitura já trouxe não entra em dobro, e vale a versão recém-criada", () => {
    expect(
      withCreated([card("a"), card("n1", "lido"), card("n2")], [card("n1"), card("n2")]),
    ).toEqual([card("a"), card("n1"), card("n2")]);
    expect(withCreated([card("a")], [card("b")])).toEqual([card("a"), card("b")]);
  });
});

describe("primeira carga", () => {
  it("cartão criado antes de ela chegar continua na lista, sem repetir e sem aviso", () => {
    // a aba criou "novo" com a primeira leitura no ar; a lista pode vir sem ele ou já com ele
    for (const rows of [[card("a")], [card("a"), card("novo")]]) {
      const first = mergeRead(new Set(["novo"]), true, rows);
      expect(first.added).toEqual([]);
      expect(first.next([card("novo")])).toEqual([card("a"), card("novo")]);

      // a leitura seguinte, já com o cartão, também não avisa
      const second = mergeRead(first.known, false, [card("a"), card("novo")]);
      expect(second.added).toEqual([]);
    }
  });

  it("cartão criado e apagado antes de ela chegar não volta, venha ou não na lista", () => {
    for (const rows of [[card("a")], [card("a"), card("apagado")]]) {
      const first = mergeRead(new Set(), true, rows, new Set(["apagado"]));
      expect(first.next([])).toEqual([card("a")]);
      expect([...first.known]).toEqual(["a"]);
    }
  });

  it("depois dela, o que veio de fora é apontado e a lista é trocada", () => {
    const read = mergeRead(new Set(["a", "apagado"]), false, [card("a"), card("fora")]);
    expect(read.added).toEqual([card("fora")]);
    expect(read.next([card("a"), card("apagado")])).toEqual([card("a"), card("fora")]);
    expect([...read.known]).toEqual(["a", "fora"]);
  });
});

describe("resposta atrasada", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** O mesmo encontro do provider: uma releitura em andamento, uma criação com resposta atrasada. */
  async function race(readMs: number, writeMs: number) {
    const guard = createWriteGuard();
    let cards = [card("a")];
    let applied = 0;
    const stale = guard.read();
    const read = later(readMs, [card("a"), card("novo")]).then((rows) => {
      if (stale()) return;
      cards = rows;
      applied += 1;
    });
    guard.begin();
    const write = later(writeMs, [card("novo")]).then((created) => {
      cards = withCreated(cards, created);
      guard.end();
    });
    await vi.advanceTimersByTimeAsync(Math.max(readMs, writeMs));
    await Promise.all([read, write]);
    return { ids: cards.map((c) => c.id), applied };
  }

  it.each([
    ["a releitura chega antes da resposta da criação", 100, 1200],
    ["a releitura chega depois", 1200, 100],
  ])("%s: um cartão só, e a releitura é descartada", async (_, readMs, writeMs) => {
    expect(await race(readMs, writeMs)).toEqual({ ids: ["a", "novo"], applied: 0 });
  });

  it("releitura que começa com a gravação aberta e chega depois do fim é descartada", () => {
    const guard = createWriteGuard();
    guard.begin();
    const stale = guard.read();
    guard.end();
    expect(stale()).toBe(true);
    expect(guard.read()()).toBe(false);
  });

  it("sem gravação no meio a releitura vale; com duas, só quando as duas acabaram", () => {
    const guard = createWriteGuard();
    expect(guard.read()()).toBe(false);
    guard.begin();
    guard.begin();
    guard.end();
    expect(guard.busy()).toBe(true);
    guard.end();
    expect(guard.busy()).toBe(false);
    expect(guard.read()()).toBe(false);
  });
});
