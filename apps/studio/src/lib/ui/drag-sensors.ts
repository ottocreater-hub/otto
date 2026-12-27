import { MouseSensor, TouchSensor } from "@dnd-kit/core";
import type { MouseEvent } from "react";

/**
 * Mouse e dedo ficam em sensores separados. O `PointerSensor` também recebe o dedo, e o
 * `pointerdown` chega antes do `touchstart`: ele ganhava do `TouchSensor` e, no iPhone, passar o
 * dedo sobre um cartão para rolar começava um arrasto.
 */
export class MainButtonMouseSensor extends MouseSensor {
  // Só o botão principal: o do meio rola a tela no Windows e não pode arrastar cartão.
  static override activators = [
    {
      eventName: "onMouseDown" as const,
      handler: ({ nativeEvent }: MouseEvent) => nativeEvent.button === 0,
    },
  ];
}

export const MOUSE_DRAG = {
  sensor: MainButtonMouseSensor,
  options: { activationConstraint: { distance: 6 } },
};

/** Com o dedo, só arrasta quem segura: antes disso, mexer é rolar a tela. */
export const TOUCH_DRAG = {
  sensor: TouchSensor,
  options: { activationConstraint: { delay: 200, tolerance: 6 } },
};

/**
 * Toque demorado: passou da espera do arrasto e soltou sem andar. O dnd-kit engole o clique nesse caso,
 * e a pessoa só queria abrir o cartão.
 */
export function isSlowTap({
  activatorEvent,
  delta,
}: {
  activatorEvent: Event;
  delta: { x: number; y: number };
}) {
  const { tolerance } = TOUCH_DRAG.options.activationConstraint;
  // Pelo nome do evento: `TouchEvent` não existe no Safari nem no Firefox do computador.
  return (
    activatorEvent.type === "touchstart" &&
    Math.abs(delta.x) < tolerance &&
    Math.abs(delta.y) < tolerance
  );
}
