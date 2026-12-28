import { describe, expect, it, vi } from "vitest";
import { cardsByDate } from "./calendar";
import { compareInColumn, groupByStatus, versionRoot, versionsOf, type ContentCard } from "./model";
import { reschedule } from "./reschedule";
import { buildToday } from "./today";

const TODAY = "2026-12-22";

function card(id: string, over: Partial<ContentCard> = {}): ContentCard {
  return {
    id,
    title: id,
    platform: "tiktok",
    status: "script",
    scheduled_date: TODAY,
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

const ids = (cards: readonly { id: string }[]) => cards.map((c) => c.id);

describe("ordem por hora", () => {
  const cards = [
    card("a-sem"),
    card("b-tarde", { scheduled_time: "18:00" }),
    card("c-cedo", { scheduled_time: "09:05" }),
    card("d-sem"),
  ];

  it("no quadro e no calendário: com hora em ordem, sem hora depois", () => {
    const expected = ["c-cedo", "b-tarde", "a-sem", "d-sem"];
    expect(ids(groupByStatus(cards).script)).toEqual(expected);
    expect(ids(cardsByDate(cards).get(TODAY) ?? [])).toEqual(expected);
  });

  it("a data continua valendo mais que a hora", () => {
    const later = card("x", { scheduled_date: "2026-12-23", scheduled_time: "00:00" });
    expect(compareInColumn(card("y", { scheduled_time: "23:59" }), later)).toBeLessThan(0);
  });

  it("no Hoje: publicar de hoje, atrasados e próximos dias", () => {
    const sections = buildToday(cards, TODAY);
    expect(sections.publish.map((i) => i.card.id)).toEqual(["c-cedo", "b-tarde", "a-sem", "d-sem"]);

    const overdue = buildToday(cards, "2026-12-23").overdue;
    expect(overdue.map((i) => i.card.id)).toEqual(["c-cedo", "b-tarde", "a-sem", "d-sem"]);

    const upcoming = buildToday(cards, "2026-12-21").upcoming;
    expect(upcoming[0]?.items.map((i) => i.card.id)).toEqual([
      "c-cedo",
      "b-tarde",
      "a-sem",
      "d-sem",
    ]);
  });

  it("a hora de publicar não reordena o que é para gravar", () => {
    const sections = buildToday(
      [
        card("a", { record_date: TODAY, scheduled_time: "20:00" }),
        card("b", { record_date: TODAY, scheduled_time: "08:00" }),
      ],
      TODAY,
    );
    expect(sections.record.map((i) => i.card.id)).toEqual(["a", "b"]);
  });
});

describe("remarcar com hora", () => {
  const updater = () => vi.fn(async (id: string, patch: object) => Boolean(id && patch));

  it("mudar de dia não manda a hora, nem ao desfazer", async () => {
    const update = updater();
    const c = card("a", { scheduled_time: "14:30" });
    const result = await reschedule([{ card: c, tag: "publish" }], "2026-12-30", update);
    await result.undo();
    expect(update.mock.calls).toEqual([
      ["a", { scheduled_date: "2026-12-30" }],
      ["a", { scheduled_date: TODAY }],
    ]);
  });

  it("desfazer 'tirar o dia' devolve dia e hora", async () => {
    const update = updater();
    const c = card("a", { scheduled_time: "14:30" });
    const result = await reschedule([{ card: c, tag: "publish" }], null, update);
    await result.undo();
    expect(update.mock.calls).toEqual([
      ["a", { scheduled_date: null }],
      ["a", { scheduled_date: TODAY, scheduled_time: "14:30" }],
    ]);
  });
});

describe("versões", () => {
  const original = card("o", { platform: "tiktok" });
  const yt = card("y", { platform: "youtube", version_of: "o" });
  const li = card("l", { platform: "linkedin", version_of: "o" });
  const other = card("z");
  const all = [li, other, original, yt];

  it("o grupo é o original, também a partir de uma cópia", () => {
    expect(versionRoot(original)).toBe("o");
    expect(versionRoot(li)).toBe("o");
    expect(ids(versionsOf(original, all))).toEqual(["y", "l"]);
    expect(ids(versionsOf(li, all))).toEqual(["o", "y"]);
    expect(versionsOf(other, all)).toEqual([]);
  });

  it("cópia de cópia grava o original", () => {
    const copy = card("c1", { version_of: versionRoot(original) });
    const copyOfCopy = card("c2", { version_of: versionRoot(copy) });
    expect(copyOfCopy.version_of).toBe("o");
  });

  it("duas versões da mesma rede vêm as duas, sempre na mesma ordem", () => {
    const newer = card("x2", {
      platform: "x",
      version_of: "o",
      created_at: "2026-12-03T00:00:00Z",
    });
    const older = card("x1", {
      platform: "x",
      version_of: "o",
      created_at: "2026-12-02T00:00:00Z",
    });
    expect(ids(versionsOf(original, [newer, original, older]))).toEqual(["x1", "x2"]);
    expect(ids(versionsOf(original, [older, newer, original]))).toEqual(["x1", "x2"]);
  });

  it("apagar o original não solta as versões", () => {
    expect(ids(versionsOf(yt, [li, yt, other]))).toEqual(["l"]);
  });
});
