import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dueReminders,
  isStale,
  LATE_MS,
  parseSent,
  publishInstant,
  SENT_TTL_MS,
  serializeSent,
  type ReminderCard,
  type ReminderPreference,
} from "./schedule";

const MINUTE = 60_000;
const card = (over: Partial<ReminderCard> = {}): ReminderCard => ({
  id: "c1",
  title: "Vídeo",
  platform: "youtube",
  status: "editing",
  scheduled_date: "2027-01-10",
  scheduled_time: "18:00",
  ...over,
});
const at = (date: string, time: string) => publishInstant(date, time) as number;
const on = (offset: ReminderPreference["offset"] = 30): ReminderPreference => ({
  on: true,
  offset,
});
const PUBLISH = () => at("2027-01-10", "18:00");

beforeEach(() => void vi.stubEnv("TZ", "America/Sao_Paulo"));
afterEach(() => void vi.unstubAllEnvs());

describe("quando avisar", () => {
  it.each([0, 30, 60] as const)(
    "antecedência de %i min: nem antes, nem um instante depois",
    (min) => {
      const due = (now: number) => dueReminders([card()], now, on(min), {}).length;
      expect(due(PUBLISH() - min * MINUTE - 1)).toBe(0);
      expect(due(PUBLISH() - min * MINUTE)).toBe(1);
    },
  );

  it("volta do repouso: ainda avisa até 15 min depois da hora, e nunca mais tarde", () => {
    const due = (now: number) => dueReminders([card()], now, on(), {}).length;
    expect(due(PUBLISH() + 10 * MINUTE)).toBe(1);
    expect(due(PUBLISH() + LATE_MS)).toBe(1);
    expect(due(PUBLISH() + LATE_MS + 1)).toBe(0);
    expect(due(PUBLISH() + 8 * 60 * MINUTE)).toBe(0);
  });

  it("avisa uma vez só; remarcar a hora, o dia ou a antecedência avisa de novo", () => {
    const [first] = dueReminders([card()], PUBLISH(), on(), {});
    const sent = { [first!.key]: PUBLISH() };
    expect(first!.key).toBe("c1|2027-01-10|18:00|30");
    expect(dueReminders([card()], PUBLISH(), on(), sent)).toEqual([]);
    expect(dueReminders([card({ scheduled_time: "18:10" })], PUBLISH(), on(), sent)).toHaveLength(
      1,
    );
    expect(dueReminders([card()], PUBLISH(), on(0), sent)).toHaveLength(1);
    const next = card({ scheduled_date: "2027-01-11" });
    expect(dueReminders([next], at("2027-01-11", "18:00"), on(), sent)).toHaveLength(1);
  });

  it("publicado, sem dia, sem hora ou com o lembrete desligado: nada", () => {
    for (const quiet of [
      card({ status: "published" }),
      card({ scheduled_date: null }),
      card({ scheduled_time: null }),
      card({ scheduled_time: "25:00" }),
    ]) {
      expect(dueReminders([quiet], PUBLISH(), on(), {})).toEqual([]);
    }
    expect(dueReminders([card()], PUBLISH(), { on: false, offset: 30 }, {})).toEqual([]);
  });

  it("meia-noite: a antecedência cai no dia anterior e o atraso no dia seguinte", () => {
    const early = card({ scheduled_time: "00:10" });
    const [reminder] = dueReminders([early], at("2027-01-09", "23:40"), on(), {});
    expect(reminder?.publishAt).toBe(at("2027-01-10", "00:10"));
    const late = card({ scheduled_time: "23:55" });
    expect(dueReminders([late], at("2027-01-11", "00:05"), on(), {})).toHaveLength(1);
  });

  it("horário de verão: vale o relógio do aparelho nos dois lados da mudança", () => {
    vi.stubEnv("TZ", "Europe/Lisbon");
    // 28/03/2027: de 01:00 salta para 02:00. 31/10/2027: de 02:00 volta para 01:00.
    for (const date of ["2027-03-27", "2027-03-28", "2027-10-31", "2027-11-01"]) {
      const publishAt = at(date, "18:00");
      const local = new Date(publishAt);
      expect([local.getHours(), local.getMinutes()]).toEqual([18, 0]);
      const c = card({ scheduled_date: date });
      expect(dueReminders([c], publishAt - 30 * MINUTE, on(), {})).toHaveLength(1);
      expect(dueReminders([c], publishAt - 30 * MINUTE - 1, on(), {})).toHaveLength(0);
    }
    // A hora que não existe anda para a frente e o lembrete não se perde.
    const gap = card({ scheduled_date: "2027-03-28", scheduled_time: "01:30" });
    expect(dueReminders([gap], at("2027-03-28", "02:30"), on(0), {})).toHaveLength(1);
  });

  it("vários de uma vez saem na ordem da hora de publicar", () => {
    const cards = [card({ id: "b", scheduled_time: "18:10" }), card({ id: "a" })];
    expect(dueReminders(cards, PUBLISH(), on(60), {}).map((r) => r.card.id)).toEqual(["a", "b"]);
  });

  it("cartaz velho: cartão apagado, publicado ou remarcado", () => {
    const [reminder] = dueReminders([card()], PUBLISH(), on(), {});
    expect(isStale(reminder!, [card({ title: "Outro nome" })])).toBe(false);
    expect(isStale(reminder!, [])).toBe(true);
    expect(isStale(reminder!, [card({ status: "published" })])).toBe(true);
    expect(isStale(reminder!, [card({ scheduled_time: "19:00" })])).toBe(true);
    expect(isStale(reminder!, [card({ scheduled_date: "2027-01-12" })])).toBe(true);
  });

  it("o que já saiu é esquecido depois de 2 dias e texto estragado não quebra", () => {
    const now = PUBLISH();
    const raw = serializeSent({ novo: now - 1, velho: now - SENT_TTL_MS });
    expect(parseSent(raw, now)).toEqual({ novo: now - 1 });
    for (const bad of [null, "", "{", "3", '{"v":2,"keys":{}}', '{"v":1,"keys":null}']) {
      expect(parseSent(bad, now)).toEqual({});
    }
  });
});
