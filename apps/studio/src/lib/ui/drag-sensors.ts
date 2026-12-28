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
 * Toque demorado no cartão: passada a espera, o dnd-kit começa o arrasto e engole o clique.
 * Se o dedo nunca saiu do lugar, a pessoa queria abrir a ficha. Quem arrasta e volta ao ponto de
 * partida não conta como toque.
 */
export function createRestingTouch() {
  const { tolerance } = TOUCH_DRAG.options.activationConstraint;
  let resting = false;
  const move = ({ x, y }: { x: number; y: number }) => {
    resting &&= Math.abs(x) < tolerance && Math.abs(y) < tolerance;
    return resting;
  };
  return {
    start(activatorEvent: Event) {
      // Pelo nome do evento: `TouchEvent` não existe no Safari nem no Firefox do computador.
      resting = activatorEvent.type === "touchstart";
    },
    move,
    /** Ao soltar: `true` se foi só um toque. */
    end: move,
    /** Dedo parado junto à borda não rola o quadro: o tremor viraria arrasto e o toque se perderia. */
    autoScroll: { canScroll: () => !resting },
    /** O dedo ainda não andou: nada foi movido, e o leitor de tela não deve dizer que foi. */
    get resting() {
      return resting;
    },
  };
}
