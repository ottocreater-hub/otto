import { describe, expect, it } from "vitest";
import {
  INITIAL_PREVIEW,
  needsRecording,
  PREVIEW_CARDS,
  previewReducer,
  type PreviewAction,
  type PreviewState,
} from "./preview";

const run = (...actions: PreviewAction[]): PreviewState =>
  actions.reduce(previewReducer, INITIAL_PREVIEW);
const card = (state: PreviewState, id: string) => state.cards.find((c) => c.id === id)!;
const missing = (state: PreviewState) => state.cards.filter(needsRecording).length;

describe("prévia da landing", () => {
  it("começa no quadro, com um cartão por dia da semana", () => {
    expect(INITIAL_PREVIEW.view).toBe("board");
    expect(INITIAL_PREVIEW.asked).toBeNull();
    expect(INITIAL_PREVIEW.cards.map((c) => c.day)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(missing(INITIAL_PREVIEW)).toBe(5);
  });

  it("montar a semana abre o calendário e devolve os sete ao começo", () => {
    const state = run(
      { type: "ask", ask: "move" },
      { type: "stage", id: "demo1", status: "published" },
      { type: "ask", ask: "plan" },
    );
    expect(state.view).toBe("calendar");
    expect(state.asked).toBe("plan");
    expect(state.cards).toEqual(PREVIEW_CARDS);
    expect(state.fresh).toBe(true);
  });

  it("passar de quarta para sexta move só o demo3", () => {
    const state = run({ type: "ask", ask: "move" });
    expect(state.view).toBe("calendar");
    expect(card(state, "demo3").day).toBe(4);
    expect(state.cards.filter((c) => c.id !== "demo3")).toEqual(
      PREVIEW_CARDS.filter((c) => c.id !== "demo3"),
    );
  });

  it("repetir o pedido só repete a resposta", () => {
    const once = run({ type: "ask", ask: "move" });
    const twice = previewReducer(once, { type: "ask", ask: "move" });
    expect(twice.cards).toBe(once.cards);
    expect(twice.asked).toBe("move");
    expect(twice.run).toBe(once.run + 1);
    expect(twice.fresh).toBe(false);
  });

  it("o que falta gravar abre o quadro e conta na hora", () => {
    const state = run(
      { type: "stage", id: "demo1", status: "editing" },
      { type: "view", view: "calendar" },
      { type: "ask", ask: "missing" },
    );
    expect(state.view).toBe("board");
    expect(state.asked).toBe("missing");
    expect(missing(state)).toBe(4);
  });

  it("chega a zero quando tudo foi gravado", () => {
    const state = run(
      ...PREVIEW_CARDS.map((c): PreviewAction => ({
        type: "stage",
        id: c.id,
        status: "published",
      })),
    );
    expect(missing(state)).toBe(0);
  });

  it("recomeçar volta ao estado inicial", () => {
    const state = run(
      { type: "ask", ask: "move" },
      { type: "stage", id: "demo2", status: "published" },
      { type: "reset" },
    );
    expect(state).toBe(INITIAL_PREVIEW);
  });
});
