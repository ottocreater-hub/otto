import { describe, expect, it } from "vitest";
import type { ContentCard } from "@/lib/cards/model";
import {
  CARD_LIMIT,
  filterOptions,
  isSearchShortcut,
  moveIndex,
  normalize,
  RECENT_LIMIT,
  searchCards,
  searchResults,
} from "./results";

function card(id: string, patch: Partial<ContentCard> = {}): ContentCard {
  return {
    id,
    title: id,
    platform: "tiktok",
    status: "idea",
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
    ...patch,
  };
}

const ids = (cards: ContentCard[]) => cards.map((c) => c.id);

describe("searchCards", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(normalize("  Edição NOVA ")).toBe("edicao nova");
    expect(ids(searchCards([card("a", { title: "Edição do vídeo" })], "EDICAO video"))).toEqual([
      "a",
    ]);
  });

  it("exige todas as palavras, em qualquer ordem", () => {
    const cards = [card("a", { title: "Rotina de manhã" }), card("b", { title: "Rotina" })];
    expect(ids(searchCards(cards, "manha rotina"))).toEqual(["a"]);
  });

  it("põe o começo do título antes, depois o resto do título e por último o texto do cartão", () => {
    const cards = [
      card("texto", { title: "Outro", script: "como filmar o café" }),
      card("meio", { title: "Meu café" }),
      card("comeco", { title: "Café da manhã" }),
    ];
    expect(ids(searchCards(cards, "cafe"))).toEqual(["comeco", "meio", "texto"]);
  });

  it("acha no gancho, na legenda e nas notas", () => {
    const cards = [
      card("g", { hook: "segredo" }),
      card("l", { caption: "segredo" }),
      card("n", { notes: "segredo" }),
    ];
    expect(ids(searchCards(cards, "segredo")).sort()).toEqual(["g", "l", "n"]);
  });

  it("mostra no máximo 8 e, sem texto, os 5 mexidos por último", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      card(`c${i}`, { updated_at: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z` }),
    );
    expect(searchCards(many, "c")).toHaveLength(CARD_LIMIT);
    expect(ids(searchCards(many, "  "))).toEqual(["c11", "c10", "c9", "c8", "c7"]);
    expect(RECENT_LIMIT).toBe(5);
  });
});

describe("searchResults", () => {
  const actions = [{ id: "new", label: "Novo cartão" }];
  const pages = [{ id: "board", label: "Quadro" }];

  it("filtra ações e telas pelo nome", () => {
    expect(filterOptions(actions, "cartao")).toEqual(actions);
    const r = searchResults({ query: "quad", cards: [], actions, pages });
    expect(r.pages).toEqual(pages);
    expect(r.actions).toEqual([]);
    expect(r.createTitle).toBeNull();
  });

  it("sem resultado, oferece criar o cartão com o texto digitado", () => {
    const r = searchResults({ query: "  Ideia Nova  ", cards: [], actions, pages });
    expect(r.createTitle).toBe("Ideia Nova");
  });

  it("sem nada digitado, não oferece criar", () => {
    const r = searchResults({ query: "", cards: [], actions: [], pages: [] });
    expect(r.createTitle).toBeNull();
  });
});

describe("teclado", () => {
  const event = { key: "k", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false };

  it("as setas dão a volta", () => {
    expect(moveIndex(0, -1, 3)).toBe(2);
    expect(moveIndex(2, 1, 3)).toBe(0);
    expect(moveIndex(0, 1, 0)).toBe(0);
  });

  it("⌘K no Mac e Ctrl K no resto", () => {
    expect(isSearchShortcut({ ...event, metaKey: true }, true)).toBe(true);
    expect(isSearchShortcut({ ...event, ctrlKey: true }, true)).toBe(false);
    expect(isSearchShortcut({ ...event, ctrlKey: true }, false)).toBe(true);
    expect(isSearchShortcut({ ...event, key: "K", ctrlKey: true }, false)).toBe(true);
    expect(isSearchShortcut(event, false)).toBe(false);
    expect(isSearchShortcut({ ...event, ctrlKey: true, shiftKey: true }, false)).toBe(false);
  });
});
