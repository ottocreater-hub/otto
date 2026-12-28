import { describe, expect, it } from "vitest";
import { scriptHeadings } from "./headings";

describe("scriptHeadings", () => {
  it("pega os três primeiros títulos, sem marcas", () => {
    const script = "## **Antes**\n\ntexto\n\n### A virada\n# Depois\n## Chamada final";
    expect(scriptHeadings(script)).toEqual(["Antes", "A virada", "Depois"]);
  });

  it("sem título, lista vazia", () => {
    expect(scriptHeadings("só texto\n#semespaço\n> ## citação")).toEqual([]);
    expect(scriptHeadings("")).toEqual([]);
  });
});
