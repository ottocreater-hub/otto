import { afterEach, describe, expect, it, vi } from "vitest";
import { todayLocal } from "@/lib/cards/calendar";
import type { ContentCard } from "@/lib/cards/model";
import { planNextWeek } from "./week";

const series = {
  id: "s1",
  name: "Dica rápida",
  platform: "tiktok" as const,
  template_ref: "ready:steps",
  weekdays: [4, 2],
  scheduled_time: "18:00",
};
const template = { hook: "gancho", script: "roteiro" };
const dayLabel = (date: string) => date.slice(8);
const plan = (over: Partial<Parameters<typeof planNextWeek>[0]> = {}) =>
  planNextWeek({ series, template, cards: [], today: "2026-12-22", dayLabel, ...over });
const card = (over: Partial<ContentCard>) => ({ id: "c", ...over }) as ContentCard;

describe("planNextWeek", () => {
  it("monta a semana que vem na virada do ano, na ordem dos dias", () => {
    const week = plan({ series: { ...series, weekdays: [5, 4, 2] } });
    expect([week.start, week.end]).toEqual(["2026-12-28", "2027-01-03"]);
    expect(week.days.map((d) => d.date)).toEqual(["2026-12-29", "2026-12-31", "2027-01-01"]);
    expect(week.rows[0]).toEqual({
      series_id: "s1",
      series_slot: "2026-12-29",
      template_ref: "ready:steps",
      title: "Dica rápida · 29",
      platform: "tiktok",
      status: "idea",
      scheduled_date: "2026-12-29",
      scheduled_time: "18:00",
      hook: "gancho",
      script: "roteiro",
    });
  });

  it("domingo ainda planeja a segunda seguinte; segunda já pula para a outra", () => {
    expect(plan({ today: "2026-12-27" }).start).toBe("2026-12-28");
    expect(plan({ today: "2026-12-28" }).start).toBe("2027-01-04");
  });

  it("dia repetido no banco aparece uma vez só", () => {
    expect(plan({ series: { ...series, weekdays: [2, 2, 4, 2] } }).rows).toHaveLength(2);
  });

  it("sem modelo (ou modelo apagado): texto vazio e nenhum modelo marcado", () => {
    expect(plan({ template: null }).rows[0]).toMatchObject({
      template_ref: null,
      hook: "",
      script: "",
    });
  });

  it("a vaga segue ocupada com o cartão mudado de dia; outra série não ocupa", () => {
    const moved = card({
      series_id: "s1",
      series_slot: "2026-12-29",
      scheduled_date: "2027-02-01",
    });
    const other = card({ series_id: "s2", series_slot: "2026-12-31" });
    const week = plan({ cards: [moved, other] });
    expect(week.days[0]).toEqual({ date: "2026-12-29", existing: moved, row: null });
    expect(week.rows.map((r) => r.series_slot)).toEqual(["2026-12-31"]);
  });

  it("semana toda criada: nada a gravar", () => {
    const cards = ["2026-12-29", "2026-12-31"].map((series_slot) =>
      card({ series_id: "s1", series_slot }),
    );
    expect(plan({ cards }).rows).toEqual([]);
  });

  describe("horário de verão", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    // os instantes são domingo 23h30 no fuso, no dia em que o relógio muda
    it.each([
      ["America/New_York", "2027-03-15T03:30:00Z", "2027-03-15", "2027-03-21"],
      ["America/New_York", "2027-11-08T04:30:00Z", "2027-11-08", "2027-11-14"],
      ["Europe/Lisbon", "2027-03-28T22:30:00Z", "2027-03-29", "2027-04-04"],
    ])("%s %s", (zone, instant, start, end) => {
      vi.stubEnv("TZ", zone);
      const week = plan({
        today: todayLocal(new Date(instant)),
        series: { ...series, weekdays: [1, 2, 3, 4, 5, 6, 7] },
      });
      expect([week.start, week.end]).toEqual([start, end]);
      expect(new Set(week.days.map((d) => d.date)).size).toBe(7);
      expect(week.days.at(-1)!.date).toBe(end);
    });

    it("semana que contém a mudança tem os sete dias, sem pular nem repetir", () => {
      const week = plan({ today: "2027-03-07", series: { ...series, weekdays: [6, 7] } });
      expect(week.days.map((d) => d.date)).toEqual(["2027-03-13", "2027-03-14"]);
    });
  });
});
