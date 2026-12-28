import { describe, expect, it, vi } from "vitest";
import { cardTemplateSaver } from "./card-template-save";
import type { RetrySafeTable, SaveResult } from "./retry-safe";

type Row = { id: string; name: string };
type Fields = { name: string };
const same = (row: Row, fields: Fields) => row.name === fields.name;

/** Banco de mentira: `lose` grava mas a resposta se perde; `hold` segura a gravação até `release()`. */
function db() {
  const rows: Row[] = [];
  const net = { lose: false, hold: false, offline: false };
  let release = () => {};
  const table: RetrySafeTable<Row, Fields> = {
    list: vi.fn(async () => (net.offline ? null : rows.map((r) => ({ ...r })))),
    insert: vi.fn(async (fields): Promise<SaveResult<Row>> => {
      if (net.hold) await new Promise<void>((done) => (release = done));
      const row = { id: String(rows.length + 1), ...fields };
      rows.push(row);
      return net.lose ? { ok: false, reason: "failed" } : { ok: true, row };
    }),
    update: vi.fn(async (id, fields): Promise<SaveResult<Row>> => {
      const row = Object.assign(
        rows.find((r) => r.id === id)!,
        fields,
      );
      return { ok: true, row };
    }),
  };
  return { rows, net, table, release: () => release() };
}

/** Grava, mas nem a resposta nem a releitura chegam: a pessoa fica sem saber. */
async function unconfirmed(d: ReturnType<typeof db>, send: (f: Fields) => unknown, name: string) {
  d.net.lose = true;
  vi.mocked(d.table.list).mockResolvedValueOnce([]).mockResolvedValueOnce(null);
  expect(await send({ name })).toEqual({ ok: false, reason: "unconfirmed" });
  d.net.lose = false;
}

describe("cardTemplateSaver", () => {
  it("fechar sem confirmação e salvar de novo não cria outro igual", async () => {
    const d = db();
    const saver = cardTemplateSaver(d.table, same);
    await unconfirmed(d, saver.form().send, "a");
    expect(await saver.form().send({ name: "a" })).toMatchObject({ ok: true });
    expect(d.rows).toHaveLength(1);
  });

  it("fechar enquanto salvava e salvar de novo antes da resposta: um só", async () => {
    const d = db();
    const saver = cardTemplateSaver(d.table, same);
    d.net.hold = true;
    const first = saver.form().send({ name: "a" });
    await vi.waitFor(() => expect(d.table.insert).toHaveBeenCalled());
    const second = saver.form().send({ name: "a" });
    d.net.hold = false;
    d.release();
    expect(await first).toMatchObject({ ok: true });
    expect(await second).toMatchObject({ ok: true });
    expect(d.rows).toHaveLength(1);
  });

  it("depois de a pessoa ver que salvou, salvar de novo é outro modelo", async () => {
    const d = db();
    const saver = cardTemplateSaver(d.table, same);
    const form = saver.form();
    await form.send({ name: "a" });
    form.seen();
    await saver.form().send({ name: "a" });
    expect(d.rows).toHaveLength(2);
  });

  it("outra abertura com outro nome cria um novo e não mexe no anterior", async () => {
    const d = db();
    const saver = cardTemplateSaver(d.table, same);
    await unconfirmed(d, saver.form().send, "a");
    await saver.form().send({ name: "b" });
    expect(d.rows.map((r) => r.name)).toEqual(["a", "b"]);
    expect(d.table.update).not.toHaveBeenCalled();
  });

  it("no mesmo formulário, mudar o nome depois de uma resposta perdida atualiza a mesma linha", async () => {
    const d = db();
    const saver = cardTemplateSaver(d.table, same);
    const form = saver.form();
    await unconfirmed(d, form.send, "a");
    await form.send({ name: "b" });
    expect(d.rows).toEqual([{ id: "1", name: "b" }]);
    form.seen();
    // o "a" não fica guardado apontando para a linha que agora é "b"
    await saver.form().send({ name: "a" });
    expect(d.rows.map((r) => r.name)).toEqual(["b", "a"]);
  });

  it("sem conseguir ler antes, nada é enviado", async () => {
    const d = db();
    d.net.offline = true;
    const saver = cardTemplateSaver(d.table, same);
    expect(await saver.form().send({ name: "a" })).toEqual({ ok: false, reason: "failed" });
    expect(d.table.insert).not.toHaveBeenCalled();
  });
});
