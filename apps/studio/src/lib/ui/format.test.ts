import { describe, expect, it } from "vitest";
import {
  formatLongDate,
  formatMonthYear,
  formatRange,
  formatShortDate,
  upperFirst,
} from "./format";

describe("datas do calendário", () => {
  it("mantém as preposições em minúscula em pt e es", () => {
    expect(formatMonthYear("2026-12-14", "pt-BR")).toBe("Dezembro de 2026");
    expect(formatMonthYear("2026-12-14", "es")).toBe("Diciembre de 2026");
    expect(formatShortDate("2026-12-14", "pt-BR")).toBe("14 de dez.");
    expect(formatLongDate("2026-12-14", "pt-BR")).toBe("Segunda-feira, 14 de dezembro");
    expect(formatRange("2026-12-14", "2026-12-20", "pt-BR")).toContain("14 de dez.");
  });

  it("em inglês só a primeira letra sobe", () => {
    expect(formatMonthYear("2026-12-14", "en")).toBe("December 2026");
  });

  it("upperFirst não mexe no resto do texto", () => {
    expect(upperFirst("dezembro de 2026", "pt-BR")).toBe("Dezembro de 2026");
    expect(upperFirst("", "pt-BR")).toBe("");
  });
});
