import { describe, expect, it } from "vitest";
import {
  formatCardDate,
  formatFieldDate,
  formatTime,
  hourOf,
  formatLongDate,
  formatShortDate,
  monthTitle,
  upperFirst,
} from "./format";

describe("datas do calendário", () => {
  it("mantém as preposições em minúscula em pt e es", () => {
    expect(monthTitle("2026-12-14", "pt-BR")).toEqual({ month: "Dezembro", year: "2026" });
    expect(monthTitle("2026-12-14", "es")).toEqual({ month: "Diciembre", year: "2026" });
    expect(formatShortDate("2026-12-14", "pt-BR", "2026-12-22")).toBe("14 de dez.");
    expect(formatLongDate("2026-12-14", "pt-BR")).toBe("Segunda-feira, 14 de dezembro");
  });

  it("em inglês só a primeira letra sobe", () => {
    expect(monthTitle("2026-12-14", "en").month).toBe("December");
  });

  it("upperFirst não mexe no resto do texto", () => {
    expect(upperFirst("dezembro de 2026", "pt-BR")).toBe("Dezembro de 2026");
    expect(upperFirst("", "pt-BR")).toBe("");
  });
});

describe("data curta do cartão", () => {
  const today = "2026-12-22";

  it("não repete o ano corrente", () => {
    expect(formatCardDate("2026-09-28", "pt-BR", today)).toBe("28 set");
    expect(formatCardDate("2026-09-28", "en", today)).toBe("Sep 28");
  });

  it("mostra o ano quando é outro, nas três línguas", () => {
    expect(formatCardDate("2027-09-28", "pt-BR", today)).toBe("28 set 2027");
    expect(formatCardDate("2027-09-28", "en", today)).toBe("Sep 28, 2027");
    expect(formatCardDate("2025-09-28", "es", today)).toBe("28 sept 2025");
    expect(formatShortDate("2027-01-04", "pt-BR", today)).toBe("4 de jan. de 2027");
  });
});

describe("formatFieldDate", () => {
  const today = "2026-12-22";

  it("chama hoje e amanhã pelo nome", () => {
    expect(formatFieldDate(today, today, "pt-BR")).toBe("Hoje, 22 dez");
    expect(formatFieldDate("2026-12-23", today, "en")).toBe("Tomorrow, Dec 23");
  });

  it("mostra o dia da semana nas outras datas", () => {
    expect(formatFieldDate("2026-12-26", today, "pt-BR")).toBe("Sábado, 26 dez");
  });

  it("inclui o ano quando é outro", () => {
    expect(formatFieldDate("2027-01-05", today, "pt-BR")).toBe("Terça-feira, 5 jan 2027");
  });
});

describe("formatTime", () => {
  it("segue o idioma", () => {
    expect(formatTime("18:00", "pt-BR")).toBe("18:00");
    expect(formatTime("18:00", "es")).toBe("18:00");
    expect(formatTime("18:00", "en").replace(/\s/g, " ")).toBe("6:00 PM");
  });

  it("no mês em inglês, tira os minutos zerados (e só eles)", () => {
    const short = (time: string, locale: string) =>
      formatTime(time, locale, { short: true }).replace(/\s/g, " ");
    expect(short("18:00", "en")).toBe("6 PM");
    expect(short("18:30", "en")).toBe("6:30 PM");
    expect(short("18:00", "pt-BR")).toBe("18:00");
  });

  it("a hora cheia para o 'à' e o 'às'", () => {
    expect([hourOf("01:30"), hourOf("18:00")]).toEqual([1, 18]);
  });
});

describe("formatFieldDate curto", () => {
  it("abrevia o dia da semana, sem ponto", () => {
    expect(formatFieldDate("2026-12-29", "2026-12-27", "pt-BR", { short: true })).toBe(
      "Ter, 29 dez",
    );
  });
});
