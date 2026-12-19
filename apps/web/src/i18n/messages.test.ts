import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  API_ERROR_CODES,
  INCONCLUSIVE_REASONS,
  SCAN_ERROR_CODES,
  SCAN_ERROR_MESSAGES,
} from "@dino/shared";
import { DB_LOCALES, FIELD_ERROR_CODES } from "@dino/shared/schemas";
import { FORM_CODES } from "@/lib/auth/form-state";
import { LOCALES, type Locale } from "@/i18n/locales";
import en from "../../messages/en.json";
import es from "../../messages/es.json";
import ptBR from "../../messages/pt-BR.json";

type Tree = { [key: string]: string | Tree };

const MESSAGES: Record<Locale, Tree> = { en, es, "pt-BR": ptBR };
const OTHERS = ["es", "pt-BR"] as const;

/** `a.b.c` → texto, para cada folha da árvore. */
function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

const FLAT = Object.fromEntries(LOCALES.map((l) => [l, flatten(MESSAGES[l])])) as Record<
  Locale,
  Map<string, string>
>;

/** Argumentos ICU (`{nome}`, `{n, plural, ...}`) e tags (`<b>…</b>`, `<br/>`) de um texto. */
function placeholders(text: string): { args: string[]; tags: string[] } {
  const args = new Set<string>();
  for (const match of text.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)) args.add(match[1] ?? "");
  const tags = new Set<string>();
  for (const match of text.matchAll(/<\/?([A-Za-z]\w*)\s*\/?>/g)) tags.add(match[1] ?? "");
  return { args: [...args].sort(), tags: [...tags].sort() };
}

function formatSample(locale: Locale, key: string, text: string): string {
  const { args, tags } = placeholders(text);
  const values: Record<string, unknown> = {};
  for (const arg of args) {
    values[arg] = new RegExp(`\\{\\s*${arg}\\s*,\\s*(plural|select|number)`).test(text) ? 1 : "x";
  }
  for (const tag of tags) values[tag] = (chunks: unknown) => String(chunks ?? "");
  const errors: string[] = [];
  const translator = createTranslator({
    locale,
    messages: MESSAGES[locale] as never,
    onError: (error) => errors.push(error.message),
  });
  const result = (translator as unknown as { rich: (k: string, v: unknown) => unknown }).rich(
    key,
    values,
  );
  expect(errors, `${locale}:${key} não formata`).toEqual([]);
  return Array.isArray(result) ? result.join("") : String(result);
}

describe("messages: paridade entre idiomas", () => {
  it.each(OTHERS)("%s tem exatamente as chaves do inglês", (locale) => {
    const english = [...FLAT.en.keys()].sort();
    const other = [...FLAT[locale].keys()].sort();
    expect(
      other.filter((k) => !FLAT.en.has(k)),
      "sobrando",
    ).toEqual([]);
    expect(
      english.filter((k) => !FLAT[locale].has(k)),
      "faltando",
    ).toEqual([]);
  });

  it.each(LOCALES)("%s: nenhum texto vazio", (locale) => {
    const empty = [...FLAT[locale]].filter(([, text]) => text.trim() === "").map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it.each(OTHERS)("%s usa os mesmos argumentos e tags ICU do inglês", (locale) => {
    const diffs: string[] = [];
    for (const [key, text] of FLAT.en) {
      const a = placeholders(text);
      const b = placeholders(FLAT[locale].get(key) ?? "");
      if (JSON.stringify(a) !== JSON.stringify(b))
        diffs.push(`${key}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    }
    expect(diffs).toEqual([]);
  });

  it.each(LOCALES)("%s: todo texto é ICU válido e formata", (locale) => {
    for (const [key, text] of FLAT[locale]) {
      const formatted = formatSample(locale, key, text);
      expect(formatted.trim(), `${locale}:${key}`).not.toBe("");
    }
  });

  it.each(OTHERS)("%s: o nome do produto continua Dino e nunca vira VibeCheck", (locale) => {
    for (const [key, text] of FLAT[locale]) {
      expect(text, `${locale}:${key}`).not.toMatch(/vibe\s?check/i);
    }
  });
});

describe("messages: cobertura dos códigos estáveis", () => {
  const cases: [string, string, readonly string[]][] = [
    ["errors.scan", "SCAN_ERROR_CODES", SCAN_ERROR_CODES],
    ["report.inconclusive", "INCONCLUSIVE_REASONS", INCONCLUSIVE_REASONS],
    ["errors.api", "API_ERROR_CODES + network_error", [...API_ERROR_CODES, "network_error"]],
    ["forms.message", "FORM_CODES", FORM_CODES],
    ["forms.fieldError", "FIELD_ERROR_CODES", FIELD_ERROR_CODES],
  ];

  for (const [prefix, label, codes] of cases) {
    it.each(LOCALES)(`${prefix}.<código> existe para todo ${label} (%s)`, (locale) => {
      const missing = codes.filter((code) => !FLAT[locale].has(`${prefix}.${code}`));
      expect(missing).toEqual([]);
    });

    it(`${prefix} não tem texto para código que não existe mais`, () => {
      const known = new Set(codes);
      const extra = [...FLAT.en.keys()]
        .filter((key) => key.startsWith(`${prefix}.`))
        .map((key) => key.slice(prefix.length + 1))
        .filter((code) => !known.has(code));
      expect(extra).toEqual([]);
    });
  }

  it("errors.scan em inglês é igual a SCAN_ERROR_MESSAGES do @dino/shared", () => {
    for (const code of SCAN_ERROR_CODES) {
      expect(FLAT.en.get(`errors.scan.${code}`), code).toBe(SCAN_ERROR_MESSAGES[code]);
    }
  });

  it("DB_LOCALES (check do banco) é igual a LOCALES (site)", () => {
    expect([...DB_LOCALES]).toEqual([...LOCALES]);
  });

  it.each(LOCALES)(
    "%s: cada código de falha de scan tem uma frase de apoio diferente por tipo",
    (locale) => {
      const support = ["targetBlocked", "invalidTarget", "ourSide"].map((k) =>
        FLAT[locale].get(`scan.failed.support.${k}`),
      );
      expect(new Set(support).size).toBe(3);
    },
  );

  it("target_blocked e invalid_target não oferecem 'Try again' (ação principal é voltar ao projeto)", () => {
    const source = readFileSync(join(__dirname, "../lib/scan/failure.ts"), "utf8");
    expect(source).toMatch(/target_blocked[^\n]*canRetry: false/);
    expect(source).toMatch(/invalid_target[^\n]*canRetry: false/);
  });
});

describe("web não mostra texto vindo do banco", () => {
  function listFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return listFiles(full);
      return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
    });
  }
  const files = [
    ...listFiles(join(__dirname, "../components")),
    ...listFiles(join(__dirname, "../app")),
  ];

  it("error_message, observed e expected não aparecem em componentes nem páginas", () => {
    const hits: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        if (/error_message|\.observed\b|\.expected\b|\bobserved\s*[:,}]/.test(line)) {
          hits.push(`${file}:${index + 1}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });
});

describe("componentes de ui sem texto fixo em inglês", () => {
  it("o 'Close' (sr-only e botão) de sheet e dialog vem de common.close", () => {
    for (const file of ["sheet.tsx", "dialog.tsx"]) {
      const source = readFileSync(join(__dirname, "../components/ui", file), "utf8");
      expect(source, file).not.toMatch(/>\s*Close\s*</);
      expect(source, file).toContain('t("close")');
    }
    expect([en.common.close, es.common.close, ptBR.common.close]).toEqual([
      "Close",
      "Cerrar",
      "Fechar",
    ]);
  });
});
