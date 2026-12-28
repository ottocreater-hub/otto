import { describe, expect, it } from "vitest";
import { createRestingTouch, MOUSE_DRAG, TOUCH_DRAG } from "./drag-sensors";

const events = [MOUSE_DRAG, TOUCH_DRAG].flatMap(({ sensor }) =>
  sensor.activators.map((a) => a.eventName),
);

function mouseStarts(button: number) {
  const activator = MOUSE_DRAG.sensor.activators[0]!;
  return activator.handler({ nativeEvent: { button } } as Parameters<typeof activator.handler>[0]);
}

describe("sensores de arrasto do Quadro", () => {
  // Um sensor de ponteiro também recebe o dedo e começa o arrasto quando a pessoa só quer rolar.
  it("nenhum sensor começa por evento de ponteiro: mouse e dedo ficam separados", () => {
    expect(events).toEqual(["onMouseDown", "onTouchStart"]);
  });

  it("o dedo precisa segurar antes de arrastar", () => {
    expect(TOUCH_DRAG.options.activationConstraint).toEqual({ delay: 200, tolerance: 6 });
  });

  it("o mouse arrasta só com o botão principal", () => {
    expect(mouseStarts(0)).toBe(true);
    expect(mouseStarts(1)).toBe(false);
    expect(mouseStarts(2)).toBe(false);
  });
});

describe("toque demorado num cartão", () => {
  /** Um gesto inteiro: começa, anda pelos pontos e solta no último. */
  function opens(type: string, ...path: [number, number][]) {
    const touch = createRestingTouch();
    touch.start(new Event(type));
    for (const [x, y] of path) touch.move({ x, y });
    const [x, y] = path.at(-1) ?? [0, 0];
    return touch.end({ x, y });
  }

  it("soltar sem andar abre o cartão, mesmo com o tremor do dedo", () => {
    expect(opens("touchstart")).toBe(true);
    expect(opens("touchstart", [2, -1], [-5, 5])).toBe(true);
  });

  it("arrastar não abre, nem voltando ao ponto de partida", () => {
    expect(opens("touchstart", [120, 0])).toBe(false);
    expect(opens("touchstart", [0, -40])).toBe(false);
    expect(opens("touchstart", [120, 0], [1, 0])).toBe(false);
    expect(opens("touchstart", [6, 0])).toBe(false);
  });

  it("o quadro só rola sozinho depois que o dedo anda", () => {
    const touch = createRestingTouch();
    touch.start(new Event("touchstart"));
    touch.move({ x: 2, y: 1 });
    expect(touch.autoScroll.canScroll()).toBe(false);
    touch.move({ x: 40, y: 0 });
    expect(touch.autoScroll.canScroll()).toBe(true);
    touch.start(new Event("mousedown"));
    expect(touch.autoScroll.canScroll()).toBe(true);
  });

  it("mouse e teclado não contam como toque", () => {
    expect(opens("mousedown")).toBe(false);
    expect(opens("keydown")).toBe(false);
  });
});
