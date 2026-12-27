import { describe, expect, it } from "vitest";
import { parseScript } from "@/lib/cards/script-markdown";
import {
  advance,
  buildPrompter,
  clampSpeed,
  DEFAULT_SIZE,
  durationSeconds,
  formatClock,
  readPrefs,
  scriptSource,
  screenKind,
  secondsLeft,
  stepSize,
  stepSpeed,
  writePrefs,
  type PromptBlock,
} from "@/lib/cards/teleprompter";

const build = (script: string, hook = "") =>
  buildPrompter(hook, parseScript(scriptSource(script)) as Parameters<typeof buildPrompter>[1]);
/** Cada bloco como "tipo: texto". */
const seen = (blocks: PromptBlock[]) =>
  blocks.map((b) =>
    b.kind === "rule" ? "rule" : `${b.kind}: ${b.runs.map((r) => r.text).join("")}`,
  );

/** Roda a rolagem com um relógio simulado, até o fim. */
function readingSeconds(words: number, speed: number, distance: number, hz: number): number {
  let position = 0;
  let frames = 0;
  while (position < distance - 1e-6 && frames < 1e6) {
    position = advance(position, 1000 / hz, { distance, words, speed });
    frames += 1;
  }
  return frames / hz;
}

describe("tempo de leitura", () => {
  it.each([
    [1500, 60],
    [6000, 60],
    [1500, 120],
    [6000, 120],
  ])("140 palavras a 1,0× levam 1 min (altura %i px, %i Hz)", (distance, hz) => {
    expect(readingSeconds(140, 1, distance, hz)).toBeCloseTo(60, 0);
  });

  it("acompanha a velocidade e não salta depois de um quadro atrasado", () => {
    expect(durationSeconds(140, 2)).toBe(30);
    expect(durationSeconds(70, 0.5)).toBe(60);
    const pace = { distance: 600, words: 140, speed: 1 };
    expect(advance(0, 5000, pace)).toBeCloseTo(1);
    expect(advance(599.9, 100, pace)).toBe(600);
    expect(advance(10, 100, { ...pace, words: 0 })).toBe(10);
  });

  it("diz quanto falta", () => {
    expect(secondsLeft(0, 1000, 140, 1)).toBe(60);
    expect(secondsLeft(500, 1000, 140, 1)).toBe(30);
    expect(secondsLeft(1000, 1000, 140, 1)).toBe(0);
    expect(formatClock(25)).toBe("0:25");
    expect(formatClock(62)).toBe("1:02");
  });
});

describe("velocidade, letra e preferências", () => {
  it("fica dentro dos limites, de 0,1 em 0,1", () => {
    expect(stepSpeed(1, 1)).toBe(1.1);
    expect(stepSpeed(1.2, -1)).toBe(1.1);
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(0.5, -1)).toBe(0.5);
    expect(clampSpeed(9)).toBe(2);
    expect(stepSize(32, 1)).toBe(36);
    expect(stepSize(96, 1)).toBe(96);
    expect(stepSize(24, -1)).toBe(24);
  });

  it("começa pelo aparelho", () => {
    const size = (width: number, height: number) => DEFAULT_SIZE[screenKind(width, height)];
    expect(size(375, 812)).toBe(32);
    expect(size(320, 568)).toBe(32);
    expect(size(667, 375)).toBe(36);
    expect(size(1440, 900)).toBe(56);
  });

  it("corrige preferência estragada", () => {
    const fallback = { speed: 1, size: null };
    for (const raw of [null, "", "x{", "3", "null", '{"speed":2}', '{"v":2,"speed":2}'])
      expect(readPrefs(raw)).toEqual(fallback);
    expect(readPrefs('{"v":1,"speed":"2","size":"big"}')).toEqual(fallback);
    expect(readPrefs('{"v":1,"speed":40,"size":1000}')).toEqual({ speed: 2, size: 96 });
    expect(readPrefs(writePrefs({ speed: 1.3, size: 48 }))).toEqual({ speed: 1.3, size: 48 });
  });
});

describe("roteiro em blocos", () => {
  it("separa fala do que é discreto: título, citação, linha e lista", () => {
    const { blocks, words } = build(
      "## Abertura\n\nOi, gente!\n\n> o número 3 bem grande\n\n---\n\n- um item\n- [x] feito\n\n1. primeiro\n\n```\ncodigo <b>\n```",
    );
    expect(seen(blocks)).toEqual([
      "cue: Abertura",
      "speech: Oi, gente!",
      "cue: o número 3 bem grande",
      "rule",
      "speech: um item",
      "speech: feito",
      "speech: primeiro",
      "speech: codigo <b>",
    ]);
    expect(words).toBe(2 + 2 + 1 + 1 + 2);
    expect(blocks[4]).toMatchObject({ marker: "•" });
    expect(blocks[6]).toMatchObject({ marker: "1." });
  });

  it.each([
    ["Tela", "Fala"],
    ["Visual", "Narração"],
    ["Cena", "Voz"],
    ["Screen", "Say"],
    ["Scene", "Voice"],
    ["Pantalla", "Narración"],
    ["Escena", "Voz"],
  ])("%s fica discreto e %s perde só o rótulo", (scene, voice) => {
    for (const script of [
      `**${scene}:** três canecas\n**${voice}:** bom dia`,
      `**${scene}**: três canecas\n**${voice}**: bom dia`,
    ]) {
      const { blocks, words } = build(script);
      expect(seen(blocks)).toEqual([`cue: ${scene}: três canecas`, "speech: bom dia"]);
      expect(words).toBe(2);
    }
  });

  it("só mexe em rótulo em negrito no começo da linha, com dois-pontos", () => {
    for (const line of [
      "olha a tela: o número",
      "Tela: sem negrito",
      "**Tela** sem dois-pontos",
      "antes **Tela:** no meio",
      "**Atenção:** isto é fala",
      "**Fala sério:** isto também",
      "respira [pausa] e sorri",
    ]) {
      const { blocks } = build(line);
      expect(seen(blocks)).toEqual([`speech: ${line.replace(/\*\*/g, "")}`]);
    }
  });

  it("aplica o rótulo também em itens de lista", () => {
    expect(seen(build("- **Tela:** caneca\n- **Fala:** oi").blocks)).toEqual([
      "cue: Tela: caneca",
      "speech: oi",
    ]);
  });

  it("mostra HTML e link javascript como texto", () => {
    const { blocks } = build(
      "<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n[clique](javascript:alert(1))",
    );
    expect(seen(blocks)).toEqual([
      "speech: <img src=x onerror=alert(1)>",
      "speech: <script>alert(1)</script>",
      "speech: clique",
    ]);
  });

  it("não perde tabela, linha entre colchetes nem tipo desconhecido", () => {
    const table = seen(build("| Cena | Fala |\n|---|---|\n| sala | oi |").blocks).join(" ");
    for (const word of ["Cena", "Fala", "sala", "oi"]) expect(table).toContain(word);
    expect(seen(build("[pausa]: respira").blocks)).toEqual(["speech: [pausa]: respira"]);
    const odd = buildPrompter("", {
      content: [
        { type: "caixa", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
        { type: "outra", content: [{ type: "text", text: "b" }] },
        { type: "solta", text: "c" },
      ],
    });
    expect(seen(odd.blocks)).toEqual(["speech: a", "speech: b", "speech: c"]);
  });

  it("põe o gancho primeiro e não o repete", () => {
    expect(seen(build("Depois o resto.", "Três canecas!").blocks)).toEqual([
      "hook: Três canecas!",
      "speech: Depois o resto.",
    ]);
    expect(build("**Fala:** três  canecas. E mais.", "Três canecas!").blocks).toHaveLength(1);
    // Palavra cortada ao meio não é a mesma frase.
    expect(build("Oito horas", "oi").blocks[0]).toMatchObject({ kind: "hook" });
  });

  it("sabe quando não há nada ou nada para falar", () => {
    expect(build("  \n\n ", "  ")).toEqual({ blocks: [], words: 0 });
    expect(seen(build("", "Só o gancho").blocks)).toEqual(["hook: Só o gancho"]);
    expect(build("# Título\n\n> cena").words).toBe(0);
  });
});
