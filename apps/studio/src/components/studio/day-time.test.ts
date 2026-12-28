import { describe, expect, it, vi } from "vitest";
import { dayChange, isTime, timePassed } from "./day-time";

const card = { scheduled_date: "2026-12-29", scheduled_time: "18:00" };

describe("tirar o dia", () => {
  it("manda dia e hora nulos na mesma gravação", () => {
    expect(dayChange(null, card).patch).toEqual({ scheduled_date: null, scheduled_time: null });
  });

  it("o Desfazer devolve os dois, também numa gravação só", async () => {
    const update = vi.fn<(patch: object) => Promise<boolean>>(() => Promise.resolve(true));
    const { patch, undo } = dayChange(null, card);
    await update(patch);
    await update(undo!);
    expect(update.mock.calls).toEqual([
      [{ scheduled_date: null, scheduled_time: null }],
      [{ scheduled_date: "2026-12-29", scheduled_time: "18:00" }],
    ]);
  });

  it("sem hora não há o que desfazer, e a hora nula vai junto", () => {
    expect(dayChange(null, { scheduled_date: "2026-12-29", scheduled_time: null })).toEqual({
      patch: { scheduled_date: null, scheduled_time: null },
      undo: null,
    });
  });

  it("mudar de dia mantém a hora (ela nem vai no pedido)", () => {
    expect(dayChange("2026-12-30", card)).toEqual({
      patch: { scheduled_date: "2026-12-30" },
      undo: null,
    });
  });
});

describe("hora que já passou", () => {
  const today = "2026-12-29";
  const planned = { ...card, status: "editing" as const };

  it("só hoje, depois da hora e sem publicar", () => {
    expect(timePassed(planned, today, "18:01")).toBe(true);
    expect(timePassed(planned, today, "18:00")).toBe(false);
    expect(timePassed({ ...planned, status: "published" }, today, "19:00")).toBe(false);
    expect(timePassed({ ...planned, scheduled_time: null }, today, "19:00")).toBe(false);
  });

  it("no dia seguinte é atraso, não hora passada", () => {
    expect(timePassed(planned, "2026-12-30", "23:00")).toBe(false);
  });
});

describe("campo de hora", () => {
  it("aceita só HH:MM de um dia", () => {
    expect(["00:00", "23:59"].every(isTime)).toBe(true);
    expect(["", "24:00", "9:00", "18:00:00"].some(isTime)).toBe(false);
  });
});
