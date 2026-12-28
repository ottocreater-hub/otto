import { describe, expect, it, vi } from "vitest";
import { createPreferenceStore, OFF, parsePreference, PREFERENCE_KEY } from "./preference";

function memory(initial?: string) {
  const items = new Map<string, string>(initial ? [[PREFERENCE_KEY, initial]] : []);
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("escolha do lembrete", () => {
  it("vem desligada, com 30 min; lixo guardado volta ao padrão", () => {
    expect(OFF).toEqual({ on: false, offset: 30 });
    for (const bad of [null, "{", "1", '{"v":2,"on":true,"offset":0}']) {
      expect(parsePreference(bad)).toEqual(OFF);
    }
    expect(parsePreference('{"v":1,"on":true,"offset":45}')).toEqual({ on: true, offset: 30 });
  });

  it("guarda no aparelho e avisa quem está olhando", () => {
    const storage = memory();
    const store = createPreferenceStore(() => storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.set({ on: true });
    store.set({ offset: 60 });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(createPreferenceStore(() => storage).get()).toEqual({
      on: true,
      offset: 60,
      saveFailed: false,
    });
  });

  it("sem poder guardar, vale enquanto a página estiver aberta e diz que não guardou", () => {
    const store = createPreferenceStore(() => {
      throw new Error("bloqueado");
    });
    store.set({ on: true });
    expect(store.get()).toEqual({ on: true, offset: 30, saveFailed: true });
  });
});
