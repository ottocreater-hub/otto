import { describe, expect, it, vi } from "vitest";
import { retrySafeCreate, settleClosed, type RetrySafeTable, type SaveResult } from "./retry-safe";

type Row = { id: string; name: string };
type Fields = { name: string };
const same = (row: Row, fields: Fields) => row.name === fields.name;

/** Banco de mentira: `lose` grava mas a resposta se perde; `offline` não grava nem lê. */
function db(initial: Row[] = []) {
  const rows = [...initial];
  const net = { lose: false, offline: false };
  const failed: SaveResult<Row> = { ok: false, reason: "failed" };
  const table: RetrySafeTable<Row, Fields> = {
    list: vi.fn(async () => (net.offline ? null : [...rows])),
    insert: vi.fn(async (fields) => {
      if (net.offline) return failed;
      const row = { id: String(rows.length + 1), ...fields };
      rows.push(row);
      return net.lose ? failed : ({ ok: true, row } as const);
    }),
    update: vi.fn(async (id, fields) => {
      const row = Object.assign(
        rows.find((r) => r.id === id)!,
        fields,
      );
      return { ok: true, row } as const;
    }),
  };
  return { rows, net, table };
}

describe("retrySafeCreate", () => {
  it("caminho normal grava uma vez, sem reler", async () => {
    const { rows, table } = db();
    expect(await retrySafeCreate(table, [], same)({ name: "a" })).toMatchObject({ ok: true });
    expect(rows).toHaveLength(1);
    expect(table.list).not.toHaveBeenCalled();
  });

  it("resposta perdida: a releitura acha a linha e conta como salvo", async () => {
    const { rows, net, table } = db();
    net.lose = true;
    expect(await retrySafeCreate(table, [], same)({ name: "a" })).toMatchObject({ ok: true });
    expect(rows).toHaveLength(1);
  });

  it("sem internet não grava; tentar de novo depois grava uma vez só", async () => {
    const { rows, net, table } = db();
    const save = retrySafeCreate(table, [], same);
    net.offline = true;
    expect(await save({ name: "a" })).toEqual({ ok: false, reason: "unconfirmed" });
    expect(await save({ name: "a" })).toEqual({ ok: false, reason: "unconfirmed" });
    net.offline = false;
    expect(await save({ name: "a" })).toMatchObject({ ok: true });
    expect(rows).toHaveLength(1);
  });

  it("chegou, a releitura falhou e o texto mudou: atualiza a mesma linha", async () => {
    const { rows, net, table } = db();
    const save = retrySafeCreate(table, [], same);
    net.lose = true;
    vi.mocked(table.list).mockResolvedValueOnce(null);
    expect(await save({ name: "a" })).toEqual({ ok: false, reason: "unconfirmed" });
    net.lose = false;
    expect(await save({ name: "a corrigido" })).toMatchObject({ ok: true });
    expect(rows).toEqual([{ id: "1", name: "a corrigido" }]);
  });

  it("linha igual que já existia antes não é confundida com a nova", async () => {
    const { rows, net, table } = db([{ id: "old", name: "a" }]);
    const save = retrySafeCreate(table, ["old"], same);
    net.offline = true;
    await save({ name: "a" });
    net.offline = false;
    await save({ name: "a" });
    expect(rows).toHaveLength(2);
  });

  it("unsure() só vale enquanto não deu para confirmar: quem fecha assim precisa reler a lista", async () => {
    const { net, table } = db();
    const save = retrySafeCreate(table, [], same);
    expect(save.unsure()).toBe(false);
    net.lose = true;
    vi.mocked(table.list).mockResolvedValueOnce(null);
    await save({ name: "a" });
    expect(save.unsure()).toBe(true);
    await save({ name: "a" });
    expect(save.unsure()).toBe(false);
  });

  it("limite do banco passa direto", async () => {
    const { table } = db();
    vi.mocked(table.insert).mockResolvedValueOnce({ ok: false, reason: "limit" });
    expect(await retrySafeCreate(table, [], same)({ name: "a" })).toEqual({
      ok: false,
      reason: "limit",
    });
    expect(table.list).not.toHaveBeenCalled();
  });
});

describe("settleClosed", () => {
  const run = (result: SaveResult<Row>) => {
    const saved = vi.fn();
    const unconfirmed = vi.fn();
    settleClosed(result, saved, unconfirmed);
    return { saved, unconfirmed };
  };

  it("fechou enquanto salvava e salvou: só põe a linha na lista", () => {
    const row = { id: "1", name: "a" };
    const { saved, unconfirmed } = run({ ok: true, row });
    expect(saved).toHaveBeenCalledWith(row);
    expect(unconfirmed).not.toHaveBeenCalled();
  });

  it("fechou enquanto salvava e não deu para confirmar: relê a lista", () => {
    const { saved, unconfirmed } = run({ ok: false, reason: "unconfirmed" });
    expect(unconfirmed).toHaveBeenCalledOnce();
    expect(saved).not.toHaveBeenCalled();
  });
});
