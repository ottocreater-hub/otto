import { describe, expect, it, vi } from "vitest";
import { savedLocale, startLocale, type CookieJar } from "./language";

const origin = "https://useotto.vercel.app";

function jar(value?: string) {
  const get = vi.fn<CookieJar["get"]>(async () => (value === undefined ? [] : [{ value }]));
  const set = vi.fn<CookieJar["set"]>(async () => {});
  return { get, set };
}

describe("idioma", () => {
  it("grava o do computador só quando não há escolha, com os atributos do site", async () => {
    const cookies = jar();
    expect(await startLocale(cookies, origin, "es", () => 1_000_000)).toBe("es");
    expect(cookies.set).toHaveBeenCalledExactlyOnceWith({
      url: origin,
      name: "dino_locale",
      value: "es",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      expirationDate: 1000 + 31_536_000,
    });
  });

  it("não marca como seguro no endereço local", async () => {
    const cookies = jar();
    await startLocale(cookies, "http://localhost:3000", "en");
    expect(cookies.set.mock.calls[0]?.[0]).toMatchObject({ secure: false });
  });

  it("respeita a escolha guardada e nunca a sobrescreve", async () => {
    for (const [saved, expected] of [
      ["pt-BR", "pt-BR"],
      ["fr", "en"],
      ["", "en"],
    ] as const) {
      const cookies = jar(saved);
      expect(await startLocale(cookies, origin, "en")).toBe(expected);
      expect(cookies.set).not.toHaveBeenCalled();
    }
  });

  it("lê só o cookie de idioma, pelo nome", async () => {
    const cookies = jar("es");
    expect(await savedLocale(cookies, origin)).toBe("es");
    expect(cookies.get).toHaveBeenCalledExactlyOnceWith({ url: origin, name: "dino_locale" });
    expect(await savedLocale(jar("fr"), origin)).toBeNull();
  });

  it("não impede o app de abrir se o cookie falhar", async () => {
    const broken: CookieJar = {
      get: () => Promise.reject(new Error("x")),
      set: () => Promise.reject(new Error("x")),
    };
    expect(await startLocale(broken, origin, "pt-BR")).toBe("pt-BR");
    expect(await savedLocale(broken, origin)).toBeNull();
  });
});
