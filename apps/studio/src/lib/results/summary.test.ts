import { describe, expect, it } from "vitest";
import type { ContentCard } from "@/lib/cards/model";
import { summarize } from "./summary";

function post(views: number | null, over: Partial<ContentCard> = {}): ContentCard {
  return {
    platform: "tiktok",
    status: "published",
    series_id: null,
    template_ref: null,
    result_views: views,
    result_likes: null,
    result_comments: null,
    result_saves: null,
    result_followers: null,
    ...over,
  } as ContentCard;
}
const many = (values: (number | null)[], over: Partial<ContentCard> = {}) =>
  values.map((v) => post(v, over));
const platforms = (cards: ContentCard[]) => summarize(cards, "result_views").byPlatform;

describe("summarize", () => {
  it("sem posts: nada a mostrar", () => {
    const empty = { rows: [], tie: false };
    expect(summarize([], "result_views")).toEqual({
      hasResults: false,
      byPlatform: empty,
      bySeries: empty,
      byTemplate: empty,
    });
  });

  it("0 número preenchido: publicado sem número conta como post, não como zero", () => {
    const cards = many([null, null, null]);
    expect(summarize(cards, "result_views").hasResults).toBe(false);
    expect(platforms(cards).rows).toEqual([
      {
        key: "tiktok",
        posts: 3,
        counted: 0,
        missing: 3,
        median: null,
        total: null,
        best: false,
      },
    ]);
  });

  it("2 posts: faltam dados, sem número", () => {
    expect(platforms(many([10, 20, null])).rows[0]).toMatchObject({
      posts: 3,
      counted: 2,
      missing: 1,
      median: null,
      total: null,
    });
  });

  it("3 posts: mediana e total; zeros de verdade contam", () => {
    expect(platforms(many([0, 0, 900, null])).rows[0]).toMatchObject({
      posts: 4,
      counted: 3,
      missing: 0,
      median: 0,
      total: 900,
    });
  });

  it("quantidade par: mediana do meio, arredondada", () => {
    expect(platforms(many([1, 2, 5, 100])).rows[0]).toMatchObject({ median: 4, total: 108 });
  });

  it("destaca só com dois grupos comparáveis; quem tem pouco vai para o fim", () => {
    const one = platforms([...many([5, 5, 5]), ...many([999, 999], { platform: "x" })]);
    expect(one.rows.map((r) => [r.key, r.best])).toEqual([
      ["tiktok", false],
      ["x", false],
    ]);
    const two = platforms([
      ...many([5, 5, 5]),
      ...many([1], { platform: "instagram" }),
      ...many([0, 9, 9], { platform: "youtube" }),
    ]);
    expect(two.rows.map((r) => [r.key, r.best])).toEqual([
      ["youtube", true],
      ["tiktok", false],
      ["instagram", false],
    ]);
  });

  it("zero também destaca e é comparável", () => {
    const group = platforms([...many([0, 0, 0], { platform: "x" }), ...many([1, 1, 1])]);
    expect(group.rows.map((r) => [r.key, r.median, r.best])).toEqual([
      ["tiktok", 1, true],
      ["x", 0, false],
    ]);
  });

  it("empate no número mostrado não destaca ninguém", () => {
    // 2,5 e 3 aparecem como 3
    const group = platforms([...many([1, 2, 3, 100]), ...many([3, 3, 3], { platform: "x" })]);
    expect(group.tie).toBe(true);
    expect(group.rows.some((r) => r.best)).toBe(false);
  });

  it("só publicados; série e modelo ignoram quem não tem", () => {
    const cards = [
      ...many([1, 2, 3], { series_id: "s1", template_ref: "ready:list" }),
      ...many([4]),
      post(1_000_000, { status: "editing", series_id: "s1" }),
    ];
    const summary = summarize(cards, "result_views");
    expect(summary.bySeries.rows).toMatchObject([{ key: "s1", posts: 3, median: 2 }]);
    expect(summary.byTemplate.rows).toMatchObject([{ key: "ready:list", posts: 3 }]);
    expect(summary.byPlatform.rows).toMatchObject([{ posts: 4, total: 10 }]);
  });

  it("cada métrica conta só onde foi preenchida", () => {
    const cards = [post(5, { result_likes: 1 }), post(6), post(7)];
    expect(summarize(cards, "result_likes").byPlatform.rows[0]).toMatchObject({ counted: 1 });
    expect(summarize(cards, "result_likes").hasResults).toBe(true);
  });
});
