import { describe, expect, it } from "vitest";
import {
  looksLikeMarkdown,
  normalizeLinkUrl,
  normalizeScript,
  parseScript,
} from "@/lib/cards/script-markdown";

describe("roteiro em Markdown", () => {
  it("guarda e devolve cada bloco do Notion como Markdown", () => {
    const md = [
      "# Título",
      "",
      "## Subtítulo",
      "",
      "### Cena",
      "",
      "- a",
      "- b",
      "",
      "1. um",
      "2. dois",
      "",
      "- [ ] gravar",
      "- [x] roteirizar",
      "",
      "> citação",
      "",
      "---",
      "",
      "**negrito** *itálico* `código` [link](https://example.test)",
    ].join("\n");
    expect(normalizeScript(md)).toBe(md);
  });

  it("mostra roteiro antigo em texto puro como foi escrito", () => {
    const doc = parseScript("Linha 1\nLinha 2\n\nParágrafo 2");
    expect(doc.content?.map((n) => n.type)).toEqual(["paragraph", "paragraph"]);
    expect(doc.content?.[0]?.content?.map((n) => n.type)).toEqual(["text", "hardBreak", "text"]);
    const back = normalizeScript("Linha 1\nLinha 2");
    expect(back).toContain("Linha 1");
    expect(back).toContain("Linha 2");
  });

  it("reconhece o checklist e o estado de cada item", () => {
    const list = parseScript("- [ ] a\n- [x] b").content?.[0];
    expect(list?.type).toBe("taskList");
    expect(list?.content?.map((i) => i.attrs?.checked)).toEqual([false, true]);
  });

  it("texto vazio vira documento vazio", () => {
    expect(normalizeScript("")).toBe("");
  });

  it("não deixa HTML escrito pelo Claude virar imagem da página", () => {
    const text = JSON.stringify(parseScript("<img src=x onerror=alert(1)>"));
    expect(text).not.toContain('"type":"image"');
  });
});

describe("endereço do link", () => {
  it("aceita endereços comuns e completa o https", () => {
    expect(normalizeLinkUrl("https://example.test/a?b=1")).toBe("https://example.test/a?b=1");
    expect(normalizeLinkUrl("  example.test/video ")).toBe("https://example.test/video");
    expect(normalizeLinkUrl("mailto:oi@example.test")).toBe("mailto:oi@example.test");
  });

  it("recusa o que não é endereço seguro", () => {
    for (const bad of [
      "",
      "   ",
      "javascript:alert(1)",
      "data:text/html,x",
      "dois mundos.com",
      "texto",
    ]) {
      expect(normalizeLinkUrl(bad)).toBeNull();
    }
  });
});

describe("texto colado", () => {
  it("reconhece Markdown e deixa texto comum em paz", () => {
    expect(looksLikeMarkdown("# Título\n\ncorpo")).toBe(true);
    expect(looksLikeMarkdown("- a\n- b")).toBe(true);
    expect(looksLikeMarkdown("- [ ] fazer")).toBe(true);
    expect(looksLikeMarkdown("isto é **forte**")).toBe(true);
    expect(looksLikeMarkdown("uma frase qualquer, sem marcas.\nOutra linha.")).toBe(false);
  });
});
