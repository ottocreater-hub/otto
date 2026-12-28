import { describe, expect, it, vi } from "vitest";
import type { ContentCard } from "./model";
import { reschedule } from "./reschedule";

const TODAY = "2026-12-22";

function card(id: string, over: Partial<ContentCard> = {}): ContentCard {
  return {
    id,
    title: id,
    platform: "tiktok",
    status: "script",
    record_date: "2026-12-18",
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
    scheduled_date: "2026-12-20",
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

const updater = (failing: string[] = []) =>
  vi.fn(async (id: string, patch: object) => Boolean(patch) && !failing.includes(id));

describe("reschedule", () => {
  it("gravar muda só record_date e publicar só scheduled_date", async () => {
    const update = updater();
    await reschedule([{ card: card("a"), tag: "record" }], TODAY, update);
    await reschedule([{ card: card("b"), tag: "publish" }], TODAY, update);
    expect(update.mock.calls).toEqual([
      ["a", { record_date: TODAY }],
      ["b", { scheduled_date: TODAY }],
    ]);
  });

  it("junta as duas tarefas do mesmo cartão em um pedido e conta as duas", async () => {
    const update = updater();
    const c = card("a");
    const result = await reschedule(
      [
        { card: c, tag: "record" },
        { card: c, tag: "publish" },
      ],
      TODAY,
      update,
    );
    expect(update).toHaveBeenCalledExactlyOnceWith("a", {
      record_date: TODAY,
      scheduled_date: TODAY,
    });
    expect(result).toMatchObject({ moved: 2, failed: 0 });
  });

  it("desfazer devolve a data original de cada cartão", async () => {
    const update = updater();
    const result = await reschedule(
      [
        { card: card("a", { record_date: "2026-12-10" }), tag: "record" },
        { card: card("b", { scheduled_date: "2026-12-12" }), tag: "publish" },
      ],
      TODAY,
      update,
    );
    update.mockClear();
    expect(await result.undo()).toBe(0);
    expect(update.mock.calls).toEqual([
      ["a", { record_date: "2026-12-10" }],
      ["b", { scheduled_date: "2026-12-12" }],
    ]);
  });

  it("falha parcial conta quantas ficaram e só desfaz as que mudaram", async () => {
    const update = updater(["b"]);
    const b = card("b");
    const result = await reschedule(
      [
        { card: card("a"), tag: "record" },
        { card: b, tag: "record" },
        { card: b, tag: "publish" },
      ],
      TODAY,
      update,
    );
    expect(result).toMatchObject({ moved: 1, failed: 2 });
    update.mockClear();
    await result.undo();
    expect(update.mock.calls.map(([id]) => id)).toEqual(["a"]);
  });

  it("desfazer diz quantas não puderam voltar", async () => {
    const update = updater();
    const result = await reschedule([{ card: card("a"), tag: "record" }], TODAY, update);
    update.mockResolvedValueOnce(false);
    expect(await result.undo()).toBe(1);
  });
});
