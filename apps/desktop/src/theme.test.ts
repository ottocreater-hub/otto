import { describe, expect, it } from "vitest";
import { frameOptions, themeFrom, themeWatchScript } from "./theme";

/** Roda o código da página com um `localStorage` e um observador de mentira. */
function run(known: string | null, stored: { value: string | null }) {
  let mutate = () => {};
  class Observer {
    constructor(callback: () => void) {
      mutate = callback;
    }
    observe() {}
    disconnect() {}
  }
  const result = new Function(
    "localStorage",
    "document",
    "MutationObserver",
    `return ${themeWatchScript(known)}`,
  )({ getItem: () => stored.value }, { documentElement: {} }, Observer) as Promise<string>;
  return { result, mutate: () => mutate() };
}

describe("tema da janela", () => {
  it("segue a escolha do site e usa o claro, padrão do site, para o resto", () => {
    expect(["light", "dark", "system", "", null, "roxo"].map(themeFrom)).toEqual([
      "light",
      "dark",
      "system",
      "light",
      "light",
      "light",
    ]);
  });

  it("responde na primeira leitura", async () => {
    await expect(run(null, { value: null }).result).resolves.toBe("");
    await expect(run(null, { value: "dark" }).result).resolves.toBe("dark");
  });

  it("depois espera a escolha mudar", async () => {
    const stored = { value: "light" };
    const { result, mutate } = run("light", stored);
    mutate();
    stored.value = "dark";
    mutate();
    await expect(result).resolves.toBe("dark");
  });
});

describe("moldura da janela", () => {
  it("no Mac esconde a barra de título e centra os botões na faixa", () => {
    expect(frameOptions("darwin")).toEqual({
      titleBarStyle: "hidden",
      titleBarOverlay: { height: 48 },
      trafficLightPosition: { x: 18, y: 17 },
    });
  });

  it("no Windows mantém a barra de título comum nesta versão", () => {
    expect(frameOptions("win32")).toEqual({});
  });
});
