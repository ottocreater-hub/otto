import { describe, expect, it } from "vitest";
import { buildToday, isRecordLate, isRecordPending, nextDate, overdueCount } from "./today";
import type { CardStatus, ContentCard } from "./model";

const TODAY = "2026-12-18";
let n = 0;

function card(over: Partial<ContentCard>): ContentCard {
  n += 1;
  return {
    id: `id-${n}`,
    title: `Cartão ${n}`,
    platform: "tiktok",
    status: "script",
    scheduled_date: null,
    record_date: null,
    scheduled_time: null,
    version_of: null,
    series_id: null,
    series_slot: null,
    template_ref: null,
    result_url: null,
    result_views: null,
    result_likes: null,
    result_comments: null,
    result_saves: null,
    result_followers: null,
    hook: "",
    script: "",
    caption: "",
    notes: "",
    position: 0,
    source: "web",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...over,
  };
}

const ids = (items: { card: ContentCard }[]) => items.map((i) => i.card.id);

describe("buildToday: Gravar hoje e Publicar hoje", () => {
  it("só entra quem tem a data de hoje", () => {
    const rec = card({ record_date: TODAY });
    const pub = card({ scheduled_date: TODAY });
    const none = card({});
    const s = buildToday([rec, pub, none], TODAY);
    expect(ids(s.record)).toEqual([rec.id]);
    expect(ids(s.publish)).toEqual([pub.id]);
    expect(s.overdue).toEqual([]);
    expect(s.upcoming).toEqual([]);
  });

  it("cartão publicado fica fora de todas as seções", () => {
    const done = card({
      status: "published",
      record_date: TODAY,
      scheduled_date: TODAY,
    });
    const old = card({
      status: "published",
      record_date: "2026-12-01",
      scheduled_date: "2026-12-02",
    });
    const soon = card({ status: "published", scheduled_date: "2026-12-20" });
    const s = buildToday([done, old, soon], TODAY);
    expect(s.record).toEqual([]);
    expect(s.publish).toEqual([]);
    expect(s.overdue).toEqual([]);
    expect(s.upcoming).toEqual([]);
  });

  it("o mesmo cartão com as duas datas de hoje aparece nas duas seções", () => {
    const c = card({ record_date: TODAY, scheduled_date: TODAY });
    const s = buildToday([c], TODAY);
    expect(ids(s.record)).toEqual([c.id]);
    expect(ids(s.publish)).toEqual([c.id]);
  });

  it("ordena por título", () => {
    const b = card({ title: "Beta", record_date: TODAY });
    const a = card({ title: "Alfa", record_date: TODAY });
    expect(ids(buildToday([b, a], TODAY).record)).toEqual([a.id, b.id]);
  });
});

describe("buildToday: Atrasados", () => {
  it.each<[CardStatus, boolean]>([
    ["idea", true],
    ["script", true],
    ["recording", true],
    ["editing", false],
    ["published", false],
  ])("gravação de ontem com etapa %s atrasa: %s", (status, late) => {
    const c = card({ status, record_date: "2026-12-17" });
    expect(ids(buildToday([c], TODAY).overdue)).toEqual(late ? [c.id] : []);
  });

  it("publicação passada atrasa em qualquer etapa menos publicado", () => {
    const edit = card({ status: "editing", scheduled_date: "2026-12-10" });
    const idea = card({ status: "idea", scheduled_date: "2026-12-17" });
    const done = card({ status: "published", scheduled_date: "2026-12-10" });
    const s = buildToday([idea, edit, done], TODAY);
    expect(ids(s.overdue)).toEqual([edit.id, idea.id]);
  });

  it("conta os dias de atraso e a fronteira é o dia de hoje (hoje não é atraso)", () => {
    const yesterday = card({ record_date: "2026-12-17" });
    const week = card({ scheduled_date: "2026-12-11", status: "editing" });
    const today = card({ record_date: TODAY });
    const s = buildToday([yesterday, week, today], TODAY);
    expect(s.overdue.map((i) => [i.tag, i.daysLate])).toEqual([
      ["publish", 7],
      ["record", 1],
    ]);
    expect(ids(s.record)).toEqual([today.id]);
  });

  it("um cartão com gravação e publicação vencidas gera duas tarefas", () => {
    const c = card({ record_date: "2026-12-10", scheduled_date: "2026-12-12" });
    const s = buildToday([c], TODAY);
    expect(s.overdue.map((i) => i.tag)).toEqual(["record", "publish"]);
  });

  it("cruza o fim do mês e do ano", () => {
    const c = card({ record_date: "2026-12-31" });
    const s = buildToday([c], "2027-01-02");
    expect(s.overdue[0]?.daysLate).toBe(2);
  });
});

describe("buildToday: Próximos 7 dias", () => {
  it("vai de amanhã até hoje + 7, agrupado por dia e em ordem", () => {
    const tomorrow = card({ record_date: "2026-12-19" });
    const edge = card({ scheduled_date: "2026-12-25" });
    const beyond = card({ scheduled_date: "2026-12-26" });
    const both = card({ record_date: "2026-12-19", scheduled_date: "2026-12-21" });
    const s = buildToday([beyond, edge, both, tomorrow], TODAY);
    expect(s.upcoming.map((d) => d.date)).toEqual(["2026-12-19", "2026-12-21", "2026-12-25"]);
    expect(s.upcoming[0]?.items.map((i) => i.card.id).sort()).toEqual(
      [both.id, tomorrow.id].sort(),
    );
    expect(s.upcoming.flatMap((d) => ids(d.items))).not.toContain(beyond.id);
  });

  it("no mesmo dia, gravar vem antes de publicar", () => {
    const pub = card({ title: "A", scheduled_date: "2026-12-20" });
    const rec = card({ title: "Z", record_date: "2026-12-20" });
    const day = buildToday([pub, rec], TODAY).upcoming[0];
    expect(day?.items.map((i) => i.tag)).toEqual(["record", "publish"]);
  });

  it("cartão sem data não aparece em lugar nenhum", () => {
    const s = buildToday([card({}), card({ status: "idea" })], TODAY);
    expect(s).toEqual({ record: [], publish: [], overdue: [], upcoming: [] });
  });
});

describe("isRecordPending / isRecordLate / overdueCount", () => {
  it("só conta a gravação antes da edição", () => {
    expect(isRecordPending(card({ record_date: TODAY, status: "recording" }))).toBe(true);
    expect(isRecordPending(card({ record_date: TODAY, status: "editing" }))).toBe(false);
    expect(isRecordPending(card({ record_date: null }))).toBe(false);
  });

  it("atrasada só se passou do dia", () => {
    expect(isRecordLate(card({ record_date: "2026-12-17" }), TODAY)).toBe(true);
    expect(isRecordLate(card({ record_date: TODAY }), TODAY)).toBe(false);
    expect(isRecordLate(card({ record_date: "2026-12-17", status: "editing" }), TODAY)).toBe(false);
  });

  it("conta as tarefas atrasadas", () => {
    const list = [card({ record_date: "2026-12-10", scheduled_date: "2026-12-11" }), card({})];
    expect(overdueCount(list, TODAY)).toBe(2);
  });
});

describe("nextDate: a data que o cartão do quadro mostra", () => {
  it("antes de gravar mostra a gravação; depois, a publicação", () => {
    const dates = { record_date: "2026-12-20", scheduled_date: "2026-12-22" };
    expect(nextDate(card(dates), TODAY)).toEqual({
      kind: "record",
      date: "2026-12-20",
      late: false,
    });
    expect(nextDate(card({ ...dates, status: "editing" }), TODAY)).toEqual({
      kind: "publish",
      date: "2026-12-22",
      late: false,
    });
  });

  it("marca o atraso, menos no publicado", () => {
    expect(nextDate(card({ record_date: "2026-12-17" }), TODAY)?.late).toBe(true);
    expect(nextDate(card({ scheduled_date: "2026-12-17" }), TODAY)?.late).toBe(true);
    expect(nextDate(card({ scheduled_date: "2026-12-17", status: "published" }), TODAY)?.late).toBe(
      false,
    );
  });

  it("publicação vencida ganha de uma gravação marcada para depois", () => {
    const c = card({ record_date: "2026-12-25", scheduled_date: "2026-12-10" });
    expect(nextDate(c, TODAY)).toEqual({ kind: "publish", date: "2026-12-10", late: true });
  });

  it("sem data não mostra nada", () => {
    expect(nextDate(card({}), TODAY)).toBeNull();
  });
});
