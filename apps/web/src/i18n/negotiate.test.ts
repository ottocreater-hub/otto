import { describe, expect, it } from "vitest";
import { localeForCountry } from "./countries";
import { LOCALES } from "./locales";
import { localeFromAcceptLanguage, negotiateLocale, parseAcceptLanguage } from "./negotiate";

describe("parseAcceptLanguage", () => {
  it("ordena por q e mantém a ordem nos empates", () => {
    expect(parseAcceptLanguage("fr;q=0.5, pt-BR, es;q=0.9, en").map((e) => e.tag)).toEqual([
      "pt-br",
      "en",
      "es",
      "fr",
    ]);
  });

  it("ignora vazio, curinga, q=0 e q inválido", () => {
    expect(parseAcceptLanguage(", *, es;q=0, en;q=abc")).toEqual([]);
  });

  it("corta cabeçalho enorme e aceita no máximo 10 entradas", () => {
    const header = Array.from({ length: 50 }, (_, i) => `x${i}`).join(",");
    expect(parseAcceptLanguage(header).length).toBeLessThanOrEqual(10);
    expect(() => parseAcceptLanguage("a".repeat(100_000))).not.toThrow();
  });

  it.each([null, undefined, ""])("%j vira lista vazia", (value) => {
    expect(parseAcceptLanguage(value)).toEqual([]);
  });
});

describe("localeFromAcceptLanguage", () => {
  it.each([
    ["pt-BR,pt;q=0.9,en;q=0.8", "pt-BR"],
    ["pt-PT", "pt-BR"],
    ["es-AR,es;q=0.9", "es"],
    ["es-MX", "es"],
    ["en-GB,en;q=0.9", "en"],
    ["fr-FR,fr;q=0.9,es;q=0.5", "es"],
    ["fr, de", null],
    ["", null],
  ])("%j → %j", (header, expected) => {
    expect(localeFromAcceptLanguage(header)).toBe(expected);
  });
});

describe("localeForCountry", () => {
  it.each([
    ["BR", "pt-BR"],
    ["PT", "pt-BR"],
    ["AR", "es"],
    ["MX", "es"],
    ["ES", "es"],
    ["US", "en"],
    ["JP", "en"],
    ["br", null],
    ["BRA", null],
    ["", null],
    [null, null],
    [undefined, null],
    ["BR; DROP", null],
  ])("%j → %j", (country, expected) => {
    expect(localeForCountry(country)).toBe(expected);
  });
});

describe("negotiateLocale (cookie → país → Accept-Language → en)", () => {
  it("cookie válido vence tudo", () => {
    expect(negotiateLocale({ cookie: "es", country: "BR", acceptLanguage: "pt-BR" })).toBe("es");
    expect(negotiateLocale({ cookie: "en", country: "BR", acceptLanguage: "pt-BR" })).toBe("en");
  });

  it.each(["fr", "pt", "EN", "<script>", "", "pt-br", "es ".repeat(5)])(
    "cookie inválido %j é ignorado",
    (cookie) => {
      expect(negotiateLocale({ cookie, country: "BR" })).toBe("pt-BR");
    },
  );

  it("país do cabeçalho confiável vence o Accept-Language", () => {
    expect(negotiateLocale({ country: "BR", acceptLanguage: "en-US" })).toBe("pt-BR");
    expect(negotiateLocale({ country: "AR", acceptLanguage: "en-US" })).toBe("es");
  });

  it("país fora do formato AA cai no Accept-Language; o resto do mundo vale en (plano I-7)", () => {
    expect(negotiateLocale({ country: "xx", acceptLanguage: "pt" })).toBe("pt-BR");
    expect(negotiateLocale({ country: "BRA", acceptLanguage: "es" })).toBe("es");
    expect(negotiateLocale({ country: "US", acceptLanguage: "es-ES" })).toBe("en");
  });

  it("sem nada entendível, inglês", () => {
    expect(negotiateLocale({})).toBe("en");
    expect(negotiateLocale({ acceptLanguage: "ja,zh;q=0.8" })).toBe("en");
  });

  it("o resultado é sempre um idioma da lista", () => {
    const inputs = ["fr", "pt", "<x>", "es", null, undefined];
    for (const cookie of inputs)
      for (const country of ["BR", "AR", "US", "", null]) {
        expect(LOCALES).toContain(negotiateLocale({ cookie, country, acceptLanguage: "de" }));
      }
  });
});
