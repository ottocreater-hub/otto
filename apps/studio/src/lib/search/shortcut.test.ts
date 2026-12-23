import { describe, expect, it, vi } from "vitest";
import { hasDialog, listenSearchShortcut } from "@/lib/search/shortcut";

/** Só o que `hasDialog` lê de um elemento. */
const dialog = ({ state = "open", visible = true } = {}) => ({
  getClientRects: () => ({ length: visible ? 1 : 0 }),
  getAttribute: () => state,
});

const page = (...dialogs: ReturnType<typeof dialog>[]) =>
  ({ querySelectorAll: () => dialogs }) as unknown as Document;

function press(root: Document, { open = false, repeat = false, key = "k", metaKey = true } = {}) {
  const target = new EventTarget();
  const show = vi.fn();
  const close = vi.fn();
  const stop = listenSearchShortcut(target, root, { mac: () => true, open, show, close });
  const event = Object.assign(new Event("keydown", { cancelable: true }), {
    key,
    metaKey,
    repeat,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
  });
  target.dispatchEvent(event);
  stop();
  return { show, close, prevented: event.defaultPrevented };
}

describe("atalho da busca", () => {
  it("abre quando não há nada por cima", () => {
    const { show, close, prevented } = press(page());
    expect(show).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(prevented).toBe(true);
  });

  it("não faz nada com outro diálogo ou painel aberto, e não deixa a tecla seguir", () => {
    const { show, close, prevented } = press(page(dialog()));
    expect(show).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(prevented).toBe(true);
  });

  it("fecha a própria busca, que também é um diálogo", () => {
    const { show, close } = press(page(dialog()), { open: true });
    expect(close).toHaveBeenCalledOnce();
    expect(show).not.toHaveBeenCalled();
  });

  it("abre com um diálogo que está fechando ou escondido", () => {
    expect(press(page(dialog({ state: "closed" }))).show).toHaveBeenCalledOnce();
    expect(press(page(dialog({ visible: false }))).show).toHaveBeenCalledOnce();
  });

  it("ignora tecla repetida e outras teclas", () => {
    expect(press(page(), { repeat: true }).show).not.toHaveBeenCalled();
    expect(press(page(), { key: "j" }).prevented).toBe(false);
    expect(press(page(), { metaKey: false }).prevented).toBe(false);
  });

  it("para os comandos do menu, o diálogo fechando ainda conta", () => {
    expect(hasDialog(page(dialog({ state: "closed" })))).toBe(true);
    expect(hasDialog(page(dialog({ visible: false })))).toBe(false);
  });
});
