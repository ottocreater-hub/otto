/**
 * Lógica da prévia interativa da landing. Tudo vive na memória da página: nada é salvo nem sai
 * pela rede. Os "pedidos ao Claude" são três respostas fixas sobre os sete cartões de exemplo.
 */
import type { CardStatus, Platform } from "@/lib/cards/model";

export type PreviewCardId = "demo1" | "demo2" | "demo3" | "demo4" | "demo5" | "demo6" | "demo7";

/** `day`: 0 é segunda, 6 é domingo, sempre da semana atual. */
export type PreviewCard = {
  id: PreviewCardId;
  day: number;
  platform: Platform;
  status: CardStatus;
};

export type PreviewView = "board" | "calendar";
export type PreviewAsk = "plan" | "move" | "missing";

export type PreviewState = {
  cards: readonly PreviewCard[];
  view: PreviewView;
  /** Último pedido atendido (define a resposta e, no quadro, o destaque). */
  asked: PreviewAsk | null;
  /** Conta os pedidos: repetir o mesmo refaz a animação e o aviso de leitor de tela. */
  run: number;
  /** A última ação foi um pedido e os cartões afetados ainda entram animados. */
  fresh: boolean;
};

export const PREVIEW_CARDS: readonly PreviewCard[] = [
  { id: "demo1", day: 0, platform: "tiktok", status: "idea" },
  { id: "demo2", day: 1, platform: "tiktok", status: "recording" },
  { id: "demo3", day: 2, platform: "youtube", status: "recording" },
  { id: "demo4", day: 3, platform: "instagram", status: "editing" },
  { id: "demo5", day: 4, platform: "x", status: "script" },
  { id: "demo6", day: 5, platform: "linkedin", status: "published" },
  { id: "demo7", day: 6, platform: "youtube", status: "idea" },
];

/** O pedido "passa o vídeo de quarta para sexta". */
const MOVED: { id: PreviewCardId; day: number } = { id: "demo3", day: 4 };

export const INITIAL_PREVIEW: PreviewState = {
  cards: PREVIEW_CARDS,
  view: "board",
  asked: null,
  run: 0,
  fresh: false,
};

/** Falta gravar o que está em ideia, roteiro ou gravação. */
export function needsRecording(card: PreviewCard): boolean {
  return card.status === "idea" || card.status === "script" || card.status === "recording";
}

export type PreviewAction =
  | { type: "ask"; ask: PreviewAsk }
  | { type: "view"; view: PreviewView }
  | { type: "stage"; id: PreviewCardId; status: CardStatus }
  | { type: "reset" };

export function previewReducer(state: PreviewState, action: PreviewAction): PreviewState {
  switch (action.type) {
    case "ask": {
      const next = { ...state, asked: action.ask, run: state.run + 1, fresh: true };
      // Monta a semana: os sete voltam ao começo.
      if (action.ask === "plan") return { ...next, view: "calendar", cards: PREVIEW_CARDS };
      if (action.ask === "missing") return { ...next, view: "board" };
      const card = state.cards.find((c) => c.id === MOVED.id);
      // Já está na sexta: só repete a resposta.
      if (card?.day === MOVED.day) return { ...next, view: "calendar", fresh: false };
      return {
        ...next,
        view: "calendar",
        cards: state.cards.map((c) => (c.id === MOVED.id ? { ...c, day: MOVED.day } : c)),
      };
    }
    case "view":
      return { ...state, view: action.view, fresh: false };
    case "stage":
      return {
        ...state,
        fresh: false,
        cards: state.cards.map((c) => (c.id === action.id ? { ...c, status: action.status } : c)),
      };
    case "reset":
      return INITIAL_PREVIEW;
  }
}
