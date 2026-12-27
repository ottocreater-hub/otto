/**
 * Contas do modo gravação, sem tela e sem navegador: velocidade, letra, preferências e o roteiro em blocos.
 */

/** "1,0×" vale isto em palavras por minuto. Único lugar para ajustar depois de um teste em voz alta. */
export const WORDS_PER_MINUTE = 140;
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 2;
const SPEED_STEP = 0.1;
export const FONT_SIZES = [24, 28, 32, 36, 42, 48, 56, 64, 76, 96] as const;
/** Altura de linha da fala. */
export const LINE_HEIGHT = 1.35;
/** Um quadro atrasado (aba que voltou, aparelho ocupado) não faz o texto saltar. */
const MAX_FRAME_MS = 100;

export const PREFS_KEY = "otto.recorder";
export type Prefs = { speed: number; size: number | null };

export function clampSpeed(speed: number): number {
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed)) * 10) / 10;
}

export function stepSpeed(speed: number, direction: 1 | -1): number {
  return clampSpeed(speed + direction * SPEED_STEP);
}

/** O tamanho da lista mais próximo. */
function nearestSize(size: number): number {
  return FONT_SIZES.reduce((best, s) => (Math.abs(s - size) < Math.abs(best - size) ? s : best));
}

export function stepSize(size: number, direction: 1 | -1): number {
  const index = FONT_SIZES.indexOf(nearestSize(size) as (typeof FONT_SIZES)[number]);
  return FONT_SIZES[Math.min(FONT_SIZES.length - 1, Math.max(0, index + direction))]!;
}

export type ScreenKind = "tall" | "short" | "wide";

/** Celular em pé, celular deitado ou computador. */
export function screenKind(width: number, height: number): ScreenKind {
  if (width > height && height < 600) return "short";
  return width >= 768 && height >= 600 ? "wide" : "tall";
}

export const DEFAULT_SIZE: Record<ScreenKind, number> = { tall: 32, short: 36, wide: 56 };

/** Lê o que foi guardado no aparelho. Valor estragado volta ao padrão; fora da faixa é corrigido. */
export function readPrefs(raw: string | null): Prefs {
  const prefs: Prefs = { speed: 1, size: null };
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (typeof value !== "object" || value === null || (value as { v?: unknown }).v !== 1)
      return prefs;
    const { speed, size } = value as { speed?: unknown; size?: unknown };
    if (typeof speed === "number" && Number.isFinite(speed)) prefs.speed = clampSpeed(speed);
    if (typeof size === "number" && Number.isFinite(size)) prefs.size = nearestSize(size);
  } catch {
    /* texto que não é JSON: fica o padrão */
  }
  return prefs;
}

export const writePrefs = (prefs: Prefs): string => JSON.stringify({ v: 1, ...prefs });

/** Quanto dura a leitura inteira, em segundos. */
export function durationSeconds(words: number, speed: number): number {
  return (words * 60) / (WORDS_PER_MINUTE * speed);
}

/**
 * Nova posição da rolagem depois de `elapsedMs`. `distance` é a altura de todo o texto: assim a letra maior
 * anda mais depressa em pixels e a leitura leva o mesmo tempo.
 */
export function advance(
  position: number,
  elapsedMs: number,
  { distance, words, speed }: { distance: number; words: number; speed: number },
): number {
  if (words <= 0 || distance <= 0) return position;
  const seconds = Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS) / 1000;
  return Math.min(distance, position + (distance / durationSeconds(words, speed)) * seconds);
}

export function secondsLeft(position: number, distance: number, words: number, speed: number) {
  const done = distance > 0 ? Math.min(1, Math.max(0, position / distance)) : 0;
  return Math.max(0, Math.ceil(durationSeconds(words, speed) * (1 - done) - 1e-6));
}

export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * O Markdown como o modo gravação lê. HTML não vira elemento nem some: aparece como texto. A linha que
 * separaria o cabeçalho de uma tabela sai (o leitor de Markdown do editor jogaria a tabela inteira fora),
 * e "[algo]: x" no começo da linha não é tratado como referência escondida.
 */
export function scriptSource(markdown: string): string {
  return markdown
    .replace(/</g, "&lt;")
    .replace(/^[ \t]*(?=.*\|)\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/gm, "")
    .replace(/^( {0,3})\[([^\]\n]+)\]:/gm, "$1\\[$2]:");
}

/** Um nó do documento do editor (o mesmo formato de `parseScript`). */
export type DocNode = {
  type?: string;
  text?: string;
  content?: DocNode[];
  marks?: { type: string }[];
  attrs?: Record<string, unknown>;
};

export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
};

export type PromptBlock =
  | { kind: "hook"; runs: Run[] }
  | { kind: "rule" }
  | {
      /** `cue` é discreto: título, citação e indicação de cena. Não conta como fala. */
      kind: "speech" | "cue";
      runs: Run[];
      /** Marcador de lista ou tarefa. */
      marker?: string;
      depth: number;
      /** Continuação do parágrafo de cima: sem espaço extra. */
      tight?: boolean;
    };

/** Rótulos em negrito, no começo da linha e com dois-pontos. Lista curta e fechada, nos três idiomas. */
const SCENE_LABELS = new Set(["tela", "visual", "cena", "screen", "scene", "pantalla", "escena"]);
const VOICE_LABELS = new Set(["fala", "narração", "voz", "say", "voice", "narración"]);

/** Tira o rótulo "Fala:" ou reconhece o "Tela:". Os dois-pontos podem estar dentro ou fora do negrito. */
function readLabel(line: Run[]): { kind: "speech" | "cue"; runs: Run[] } {
  let end = 0;
  while (end < line.length && line[end]!.bold) end += 1;
  let label = line
    .slice(0, end)
    .map((r) => r.text)
    .join("")
    .trim();
  const rest = line.slice(end);
  if (label.endsWith(":")) label = label.slice(0, -1).trim();
  else if (rest[0] && /^\s*:/.test(rest[0].text))
    rest[0] = { ...rest[0], text: rest[0].text.replace(/^\s*:/, "") };
  else return { kind: "speech", runs: line };

  const name = label.toLocaleLowerCase();
  if (SCENE_LABELS.has(name)) return { kind: "cue", runs: line };
  if (!VOICE_LABELS.has(name)) return { kind: "speech", runs: line };
  if (rest[0]) rest[0] = { ...rest[0], text: rest[0].text.replace(/^\s+/, "") };
  return { kind: "speech", runs: rest.filter((r) => r.text !== "") };
}

/** Os textos de um trecho, partidos onde há quebra de linha. Nó desconhecido entrega o texto de dentro. */
function linesOf(nodes: DocNode[], code = false): Run[][] {
  const lines: Run[][] = [[]];
  const visit = (node: DocNode) => {
    if (node.type === "hardBreak") {
      lines.push([]);
      return;
    }
    if (typeof node.text === "string") {
      const marks = new Set((node.marks ?? []).map((m) => m.type));
      // Dentro de código o "&lt;" que entrou no lugar do "<" não é convertido de volta pelo leitor.
      const raw = code || marks.has("code") ? node.text.replace(/&lt;/g, "<") : node.text;
      raw.split("\n").forEach((text, index) => {
        if (index > 0) lines.push([]);
        if (text === "") return;
        lines.at(-1)!.push({
          text,
          ...(marks.has("bold") && { bold: true }),
          ...(marks.has("italic") && { italic: true }),
          ...(marks.has("strike") && { strike: true }),
        });
      });
    }
    node.content?.forEach(visit);
  };
  nodes.forEach(visit);
  return lines.filter((line) => line.some((r) => r.text.trim() !== ""));
}

const INLINE = new Set(["text", "hardBreak"]);

type Context = { quote: boolean; depth: number; marker?: string };

function walk(node: DocNode, context: Context, blocks: PromptBlock[]): void {
  const { quote, depth } = context;
  let marker = context.marker;
  const push = (lines: Run[][], kind: "speech" | "cue", labels: boolean) => {
    let first = true;
    for (const line of lines) {
      const read = labels ? readLabel(line) : { kind: "speech" as const, runs: line };
      if (read.runs.length === 0) continue;
      blocks.push({
        kind: quote || kind === "cue" ? "cue" : read.kind,
        runs: read.runs,
        depth,
        ...(marker !== undefined && { marker }),
        ...(!first && { tight: true }),
      });
      marker = undefined;
      first = false;
    }
  };

  switch (node.type) {
    case "horizontalRule":
      blocks.push({ kind: "rule" });
      return;
    case "heading":
      push(linesOf(node.content ?? []), "cue", false);
      return;
    case "codeBlock":
      push(linesOf(node.content ?? [], true), "speech", false);
      return;
    case "blockquote":
      for (const child of node.content ?? []) walk(child, { ...context, quote: true }, blocks);
      return;
    case "bulletList":
    case "orderedList":
    case "taskList": {
      const start = typeof node.attrs?.start === "number" ? node.attrs.start : 1;
      (node.content ?? []).forEach((item, index) => {
        const mark =
          node.type === "orderedList"
            ? `${start + index}.`
            : node.type === "taskList"
              ? item.attrs?.checked
                ? "✓"
                : "□"
              : "•";
        (item.content ?? []).forEach((child, i) => {
          const nested = child.type?.endsWith("List");
          walk(
            child,
            { quote, depth: nested ? depth + 1 : depth, marker: i === 0 ? mark : undefined },
            blocks,
          );
        });
      });
      return;
    }
  }

  // Parágrafo, texto solto ou um tipo que não conhecemos: nada some.
  const children = node.content ?? [];
  if (node.type === "paragraph" || node.text || children.every((c) => INLINE.has(c.type ?? ""))) {
    push(linesOf(node.text ? [node] : children), "speech", true);
  } else {
    for (const child of children) walk(child, context, blocks);
  }
}

const textOf = (runs: Run[]) => runs.map((r) => r.text).join("");
const wordsIn = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** O texto já diz a frase? Sem contar maiúsculas, espaços e pontuação, e sem cortar palavra ao meio. */
function contains(text: string, phrase: string): boolean {
  const split = (s: string) => s.toLocaleLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const words = split(text);
  const wanted = split(phrase).join("");
  if (wanted === "") return false;
  return words.some((_, from) => {
    let joined = "";
    for (let i = from; i < words.length && joined.length < wanted.length; i += 1)
      joined += words[i];
    return joined === wanted;
  });
}

/**
 * O que vai para a tela: o gancho (se o roteiro não o repete) e o roteiro. `words` conta só o que é fala.
 */
export function buildPrompter(
  hook: string,
  doc: DocNode,
): { blocks: PromptBlock[]; words: number } {
  const blocks: PromptBlock[] = [];
  for (const node of doc.content ?? []) walk(node, { quote: false, depth: 0 }, blocks);

  const spoken = blocks.map((b) => (b.kind === "speech" ? textOf(b.runs) : "")).join(" ");
  const opening = hook.trim();
  if (opening && !contains(spoken, opening))
    blocks.unshift({ kind: "hook", runs: [{ text: opening }] });

  const words = blocks.reduce(
    (total, b) =>
      b.kind === "speech" || b.kind === "hook" ? total + wordsIn(textOf(b.runs)) : total,
    0,
  );
  return { blocks, words };
}
