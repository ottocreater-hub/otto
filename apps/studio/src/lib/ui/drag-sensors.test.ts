import { describe, expect, it } from "vitest";
import { isSlowTap, MOUSE_DRAG, TOUCH_DRAG } from "./drag-sensors";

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

  it("toque demorado sem andar abre o cartão; arrasto, mouse e teclado não contam", () => {
    const tap = (type: string, x: number, y: number) =>
      isSlowTap({ activatorEvent: new Event(type), delta: { x, y } });
    expect(tap("touchstart", 0, 0)).toBe(true);
    expect(tap("touchstart", -5, 5)).toBe(true);
    expect(tap("touchstart", 6, 0)).toBe(false);
    expect(tap("touchstart", 0, -40)).toBe(false);
    expect(tap("mousedown", 0, 0)).toBe(false);
    expect(tap("keydown", 0, 0)).toBe(false);
  });
});
