import { describe, expect, it } from "vitest";
import {
  looksLikeMarkdown,
  normalizeLinkUrl,
  normalizeScript,
  parseScript,
  compactLinks,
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

/** O texto que a pessoa vê no editor. */
function visibleText(markdown: string): string {
  type Node = { type?: string; text?: string; content?: Node[] };
  const read = (node: Node): string =>
    node.text ?? (node.content ?? []).map(read).join(node.type === "doc" ? "\n" : "");
  return read(parseScript(markdown) as Node);
}

/** O que o campo guarda depois de cada uma de cinco gravações seguidas. */
function saves(markdown: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < 5; i += 1) out.push(normalizeScript(out.at(-1) ?? markdown));
  return out;
}

/** Endereços dos links que o editor monta. */
function hrefs(markdown: string): unknown[] {
  return [...JSON.stringify(parseScript(markdown)).matchAll(/"href":"([^"]*)"/g)].map((m) => m[1]);
}

describe("o que o editor não sabe mostrar", () => {
  // [o que é, roteiro, trechos que têm de continuar na tela]
  const cases: [string, string, string[]][] = [
    [
      "tabela",
      "| Cena | Fala |\n|---|---|\n| sala | oi gente |\n| rua | tchau |",
      ["| Cena | Fala |", "|---|---|", "| sala | oi gente |", "| rua | tchau |"],
    ],
    [
      "tabela colada no texto",
      "Antes\n| a | b |\n|---|---|\n| 1 | 2 |\nDepois",
      ["Antes", "| 1 | 2 |", "Depois"],
    ],
    ["tabela em citação", "> | a | b |\n> |---|---|\n> | 1 | 2 |", ["| a | b |", "| 1 | 2 |"]],
    ["<img>", 'Antes <img src="a.png" alt="capa"> depois', ['<img src="a.png" alt="capa">']],
    [
      "<video>",
      '<video controls>\n  <source src="a.mp4">\n</video>\n\nDepois',
      ["<video controls>", '<source src="a.mp4">', "</video>", "Depois"],
    ],
    ["comentário", "<!-- cortar -->\n\nFala", ["<!-- cortar -->", "Fala"]],
    ["comentário de várias linhas", "<!--\nnão falar\n-->\nFala", ["<!--", "não falar", "-->"]],
    [
      "imagem",
      '![capa](https://example.test/a_b.png "Título")',
      ["!capa"], // o endereço vai no link
    ],
    ["imagem sem legenda", "Veja ![](https://example.test/a.png) aqui", ["aqui"]],
    ["imagem dentro de link", "[![selo](b.png)](https://example.test)", ["![selo](b.png)"]],
    [
      "duas imagens num link",
      "[![um](1.png) ![dois](2.png)](c.png)",
      ["![um](1.png) ![dois](2.png)"],
    ],
    ["endereço com espaço", "![capa](<https://example.test/a b.png>)", ["!capa"]],
    ["link sem texto", "[](https://example.test/a)", ["https://example.test/a"]],
    [
      "link de referência",
      'Veja [o site][s].\n\n[s]: https://example.test/pagina "Nome"',
      ["[o site][s]", "[s]: ", "https://example.test/pagina", '"Nome"'],
    ],
  ];

  it.each(cases)("não apaga: %s", (_name, markdown, kept) => {
    const rounds = saves(markdown);
    for (const piece of kept) {
      expect(visibleText(markdown)).toContain(piece);
      expect(visibleText(rounds.at(-1)!)).toContain(piece);
    }
    // Salvar de novo não muda mais nada: barras e escapes não se acumulam.
    expect(rounds).toEqual(Array(5).fill(rounds[0]));
    expect(hrefs(rounds[0]!)).toEqual(hrefs(markdown));
  });

  it("guarda o endereço de toda imagem em Markdown", () => {
    const md = [
      "![capa](https://example.test/1.png)",
      "![](https://example.test/2.png)",
      "[![](3.png)](https://example.test/4)",
      "![x](data:image/png;base64,QUJD)",
    ].join("\n\n");
    const saved = saves(md).at(-1)!;
    for (const address of ["1.png", "2.png", "3.png", "example.test/4", "base64,QUJD"]) {
      expect(saved).toContain(address);
    }
  });

  it("deixa o Markdown comum igual, gravação após gravação", () => {
    const md = [
      "# Título com [link](https://example.test)",
      "",
      "**Fala:** olá, *pessoal* e ~~tchau~~",
      "",
      "- a",
      "- **b**",
      "  - c",
      "",
      "1. um",
      "2. dois",
      "",
      "- [ ] gravar",
      "- [x] roteirizar",
      "",
      "> citação com [link](https://example.test/a_(b))",
      "",
      "```",
      "<img> | a | b | ![c](d)",
      "```",
    ].join("\n");
    expect(saves(md)).toEqual(Array(5).fill(md));
  });

  it("<img onerror> e link javascript: não viram imagem nem elemento", () => {
    const md = "<img src=x onerror=alert(1)>\n\n<a href=javascript:alert(2)>a</a>";
    const doc = JSON.stringify(parseScript(md));
    expect(doc).not.toMatch(/"type":"image"|"href"/);
    expect(visibleText(md)).toContain("<img src=x onerror=alert(1)>");
    expect(visibleText(md)).toContain("<a href=javascript:alert(2)>a</a>");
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

describe("endereço solto", () => {
  const url = "https://example.com/a?b=1";

  it("continua curto depois de editar", () => {
    for (const text of [url, `veja ${url} hoje`, `- ${url}\n- fim`, `Fonte: ${url}.`]) {
      expect(compactLinks(normalizeScript(text))).toBe(text);
    }
  });

  it("não mexe em link com rótulo, imagem escrita ou código", () => {
    for (const text of [
      `[aqui](${url})`,
      `![${url}](${url})`,
      `\`\`\`\n[${url}](${url})\n\`\`\``,
      `\`[${url}](${url})\``,
    ]) {
      expect(compactLinks(text)).toBe(text);
    }
  });
});
