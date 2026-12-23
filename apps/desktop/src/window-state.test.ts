import { describe, expect, it } from "vitest";
import { DEFAULT_STATE, MIN_SIZE, restoreWindowState } from "./window-state";

const laptop = { x: 0, y: 25, width: 1440, height: 875 };
const external = { x: 1440, y: 0, width: 2560, height: 1440 };

describe("tamanho e posição da janela", () => {
  it("usa o padrão quando não há nada salvo ou o arquivo veio errado", () => {
    for (const saved of [undefined, null, "x", 3, { width: "grande", x: NaN }]) {
      expect(restoreWindowState(saved, [laptop])).toEqual(DEFAULT_STATE);
    }
  });

  it("restaura o que foi salvo", () => {
    const saved = { x: 1600, y: 100, width: 1500, height: 900, maximized: true };
    expect(restoreWindowState(saved, [laptop, external])).toEqual(saved);
  });

  it("esquece a posição de um monitor desligado e cabe na tela que sobrou", () => {
    const saved = { x: 1600, y: 100, width: 2000, height: 1200 };
    expect(restoreWindowState(saved, [laptop])).toEqual({
      width: 1440,
      height: 875,
      maximized: false,
    });
  });

  it("não deixa a barra de título fora da tela", () => {
    const above = restoreWindowState({ x: 10, y: -500, width: 800, height: 600 }, [laptop]);
    expect(above.x).toBeUndefined();
    const left = restoreWindowState({ x: -790, y: 100, width: 800, height: 600 }, [laptop]);
    expect(left.x).toBeUndefined();
  });

  it("sobe para o mínimo um tamanho salvo menor, como o da versão anterior", () => {
    expect(restoreWindowState({ width: 420, height: 400 }, [laptop])).toMatchObject(MIN_SIZE);
    expect(MIN_SIZE).toEqual({ width: 720, height: 560 });
  });
});
