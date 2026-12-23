import { describe, expect, it, vi } from "vitest";
import { listenDesktopCommands, type DesktopActions } from "./commands";

function setup(dialog = false) {
  const target = new EventTarget();
  const actions = {
    hasDialog: vi.fn(() => dialog),
    search: vi.fn(),
    newCard: vi.fn(),
    goTo: vi.fn(),
  } satisfies DesktopActions;
  const stop = listenDesktopCommands(target, actions);
  const send = (name: string) => target.dispatchEvent(new Event(name));
  return { actions, send, stop };
}

describe("listenDesktopCommands", () => {
  it("faz uma coisa só para cada um dos cinco comandos", () => {
    const { actions, send } = setup();
    send("otto:search");
    send("otto:new-card");
    send("otto:today");
    send("otto:board");
    send("otto:calendar");
    expect(actions.search).toHaveBeenCalledTimes(1);
    expect(actions.newCard).toHaveBeenCalledTimes(1);
    expect(actions.goTo.mock.calls).toEqual([["/today"], ["/board"], ["/calendar"]]);
  });

  it("não faz nada com um diálogo aberto", () => {
    const { actions, send } = setup(true);
    for (const name of ["search", "new-card", "today", "board", "calendar"]) send(`otto:${name}`);
    expect(actions.search).not.toHaveBeenCalled();
    expect(actions.newCard).not.toHaveBeenCalled();
    expect(actions.goTo).not.toHaveBeenCalled();
  });

  it("ignora nome de fora da lista e para de escutar", () => {
    const { actions, send, stop } = setup();
    send("otto:delete");
    stop();
    send("otto:search");
    expect(actions.hasDialog).not.toHaveBeenCalled();
    expect(actions.search).not.toHaveBeenCalled();
  });
});
