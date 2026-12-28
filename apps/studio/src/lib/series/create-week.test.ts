import { describe, expect, it, vi } from "vitest";
import { CARD_COLUMNS, type NewCard } from "@/lib/cards/model";
import { insertSeriesWeek } from "./create-week";

const rows: NewCard[] = [
  { title: "a", platform: "x", series_id: "s1", series_slot: "2026-12-29" },
  { title: "b", platform: "x", series_id: "s1", series_slot: "2026-12-31" },
];

function fake(result: { data: unknown; error: unknown }) {
  const select = vi.fn(async () => result);
  const upsert = vi.fn(() => ({ select }));
  const from = vi.fn(() => ({ upsert }));
  const client = { from } as unknown as Parameters<typeof insertSeriesWeek>[0];
  return { client, from, upsert, select };
}

describe("insertSeriesWeek", () => {
  it("nunca sobrescreve: ignora o que já ocupa a vaga", async () => {
    const db = fake({ data: [{ id: "1" }], error: null });
    expect(await insertSeriesWeek(db.client, rows)).toEqual([{ id: "1" }]);
    expect(db.from).toHaveBeenCalledWith("content_cards");
    expect(db.upsert).toHaveBeenCalledWith(rows, {
      onConflict: "user_id,series_id,series_slot",
      ignoreDuplicates: true,
      defaultToNull: false,
    });
    expect(db.select).toHaveBeenCalledWith(CARD_COLUMNS);
  });

  it("tudo já criado é sucesso vazio; só a falha é null", async () => {
    expect(await insertSeriesWeek(fake({ data: [], error: null }).client, rows)).toEqual([]);
    const failed = fake({ data: null, error: { message: "x" } });
    expect(await insertSeriesWeek(failed.client, rows)).toBeNull();
  });

  it("sem linhas não chama o banco", async () => {
    const db = fake({ data: [], error: null });
    expect(await insertSeriesWeek(db.client, [])).toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
  });
});
