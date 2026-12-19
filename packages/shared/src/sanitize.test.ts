import { describe, expect, it } from "vitest";

import { redactEvidence, redactText, redactUrl } from "./sanitize";
import {
  caseLabel,
  materialize,
  runnableCases,
  type FixtureCase,
} from "./test-support/ssrf-fixture";

interface Expect {
  equals?: unknown;
  contains?: string[];
  notContains?: string[];
  notContainsInJson?: string[];
  notThrows?: boolean;
  maxElapsedMs?: number;
  maxLength?: number;
  maxResultLength?: number;
  idempotent?: boolean;
  inputUnchanged?: boolean;
  notSameReference?: boolean;
  maxDepth?: number;
  objectPrototypeClean?: boolean;
  jsonStringifiable?: boolean;
  typeofAt?: Record<string, string>;
}

function timed<T>(fn: () => T): { value: T; elapsed: number } {
  const started = performance.now();
  const value = fn();
  return { value, elapsed: performance.now() - started };
}

function assertString(result: string, e: Expect): void {
  if (e.equals !== undefined) expect(result).toBe(e.equals);
  for (const part of e.contains ?? []) expect(result).toContain(part);
  for (const part of e.notContains ?? []) expect(result).not.toContain(part);
  if (e.maxLength !== undefined) expect(result.length).toBeLessThanOrEqual(e.maxLength);
  if (e.maxResultLength !== undefined) expect(result.length).toBeLessThanOrEqual(e.maxResultLength);
}

describe("matriz Q1: redactUrl", () => {
  for (const c of runnableCases("redactUrl")) {
    it(caseLabel(c), () => {
      const e = c.expect as Expect;
      if (e.notThrows) expect(() => redactUrl(materialize(c.input) as string)).not.toThrow();
      const { value, elapsed } = timed(() => redactUrl(materialize(c.input)));
      assertString(value, e);
      if (e.maxElapsedMs !== undefined) expect(elapsed).toBeLessThan(e.maxElapsedMs);
    });
  }
});

describe("matriz Q1: redactText", () => {
  for (const c of runnableCases("redactText")) {
    it(caseLabel(c), () => {
      const e = c.expect as Expect;
      const input = materialize(c.input) as string;
      const options = c.options as { maxLength?: number } | undefined;
      if (e.notThrows) expect(() => redactText(input, options)).not.toThrow();
      const { value, elapsed } = timed(() => redactText(input, options));
      assertString(value, e);
      if (e.idempotent) expect(redactText(value, options)).toBe(value);
      if (e.maxElapsedMs !== undefined) expect(elapsed).toBeLessThan(e.maxElapsedMs);
    });
  }
});

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function buildEvidenceInput(c: FixtureCase): unknown {
  const input = c.input as Record<string, unknown>;
  switch (input?.gen) {
    case "deep": {
      let node: unknown = input.leaf;
      for (let i = 0; i < Number(input.depth); i++) node = { child: node };
      return node;
    }
    case "circular": {
      const root: Record<string, unknown> = { a: 1 };
      root.self = root;
      root.list = [root];
      return root;
    }
    case "jsonParse":
      return JSON.parse(input.json as string);
    case "bigint":
      // O literal @@BIGINT@@ do molde vira BigInt(value); JSON não representa bigint.
      return JSON.parse(JSON.stringify(input.template), (_k, v: unknown) =>
        v === "@@BIGINT@@" ? BigInt(String(input.value)) : v,
      );
    case "wrap":
      return { [String(input.key)]: materialize({ gen: input.string }) };
    default:
      // O leitor da fixture já barra `gen` desconhecido; esta é a segunda trava.
      if (input !== null && typeof input === "object" && "gen" in input)
        throw new Error(`${c.id}: gerador desconhecido: ${String(input.gen)}`);
      return input;
  }
}

function valueAt(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], root);
}

function jsonDepth(value: unknown): number {
  if (typeof value !== "object" || value === null) return 0;
  return 1 + Math.max(0, ...Object.values(value).map(jsonDepth));
}

describe("matriz Q1: redactEvidence", () => {
  for (const c of runnableCases("redactEvidence")) {
    it(caseLabel(c), () => {
      const e = c.expect as Expect;
      const input = buildEvidenceInput(c);
      const before = JSON.stringify(input === null ? null : safeStringify(input));
      if ((c.options as { freezeInput?: boolean } | undefined)?.freezeInput) deepFreeze(input);

      if (e.notThrows) expect(() => redactEvidence(input)).not.toThrow();
      const { value, elapsed } = timed(() => redactEvidence(input));

      if (e.equals !== undefined) expect(value).toEqual(e.equals);
      if (e.jsonStringifiable) expect(() => JSON.stringify(value)).not.toThrow();
      for (const [path, type] of Object.entries(e.typeofAt ?? {}))
        expect(typeof valueAt(value, path)).toBe(type);
      if (e.maxElapsedMs !== undefined) expect(elapsed).toBeLessThan(e.maxElapsedMs);
      if (e.notSameReference) expect(value).not.toBe(input);
      if (e.inputUnchanged) expect(JSON.stringify(safeStringify(input))).toBe(before);
      for (const part of e.notContainsInJson ?? [])
        expect(JSON.stringify(value)).not.toContain(part);
      if (e.maxDepth !== undefined) expect(jsonDepth(value)).toBeLessThanOrEqual(e.maxDepth + 1);
      if (e.objectPrototypeClean) expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(elapsed).toBeLessThan(1000);
    });
  }
});

function safeStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, (_k, v: unknown) => {
    if (typeof v === "bigint") return `${v}n`;
    if (typeof v === "object" && v !== null) {
      if (seen.has(v)) return "[cycle]";
      seen.add(v);
    }
    return v;
  });
}

describe("sanitize: casos extras", () => {
  it("redactUrl: esquemas não web viram [invalid-url]", () => {
    expect(redactUrl("javascript:alert(1)")).toBe("[invalid-url]");
    expect(redactUrl("ftp://example.com/a")).toBe("[invalid-url]");
    expect(redactUrl("file:///etc/passwd")).toBe("[invalid-url]");
  });

  it("redactUrl: segmento com percent-encoding inválido é trocado", () => {
    expect(redactUrl("https://example.com/%E0%A4%A")).toBe("https://example.com/[redacted]");
  });

  it("redactUrl: segmento codificado que esconde e-mail é trocado", () => {
    expect(redactUrl("https://example.com/u/ana%40example.com")).not.toContain("ana");
  });

  it("redactUrl: query sem valor e pares vazios", () => {
    expect(redactUrl("https://example.com/?flag&&x=1")).toBe(
      "https://example.com/?flag=[redacted]&x=[redacted]",
    );
  });

  it("redactUrl: aceita ws e wss", () => {
    expect(redactUrl("wss://example.com/socket?t=1")).toBe("wss://example.com/socket?t=[redacted]");
  });

  it("redactText: entrada que não é string vira texto vazio", () => {
    expect(redactText(undefined as unknown as string)).toBe("");
  });

  it("redactText: maxLength 0 devolve vazio", () => {
    expect(redactText("abc", { maxLength: 0 })).toBe("");
  });

  it("redactText: não corta um par substituto (emoji) ao meio", () => {
    const result = redactText("ab🦖cd", { maxLength: 4 });
    expect(result).toBe("ab…");
  });

  it("redactText: pontuação depois da URL fica fora dela", () => {
    expect(redactText("veja https://example.com/a?k=1, ok")).toBe(
      "veja https://example.com/a?k=[redacted], ok",
    );
    expect(redactText("(veja https://example.com/a)")).toBe("(veja https://example.com/a)");
  });

  it("redactText: e-mail sem domínio válido fica como está", () => {
    expect(redactText("a @ b e x@localhost e @@@")).toBe("a @ b e x@localhost e @@@");
  });

  it("redactText: slug longo com hifens não é segredo", () => {
    expect(redactText("my-very-long-blog-post-title-about-testing-apps")).toBe(
      "my-very-long-blog-post-title-about-testing-apps",
    );
  });

  it("redactText: blob opaco misto de 32+ caracteres é segredo", () => {
    expect(redactText("t=Zm9vYmFyMTIzNDU2Nzg5MGFiY2RlZmdoaWprbG1ub3A")).not.toContain("Zm9vYmFy");
  });

  it("redactEvidence: tipos variados", () => {
    const date = new Date("2026-01-02T03:04:05.000Z");
    const out = redactEvidence({
      d: date,
      bad: new Date("x"),
      f: () => 1,
      s: Symbol("s"),
      n: 10n,
      u: undefined,
    }) as Record<string, unknown>;
    expect(out).toEqual({
      d: "2026-01-02T03:04:05.000Z",
      bad: null,
      f: "[unsupported]",
      s: "[unsupported]",
      n: "10",
      u: undefined,
    });
  });

  it("redactEvidence: array na raiz e profundidade acima de 8 vira [truncated]", () => {
    const out = redactEvidence([[[[[[[[[["fundo"]]]]]]]]]]);
    expect(JSON.stringify(out)).toContain("[truncated]");
    expect(JSON.stringify(out)).not.toContain("fundo");
  });

  it("redactEvidence: referência repetida (não circular) é copiada nas duas posições", () => {
    const shared = { k: "v" };
    expect(redactEvidence({ a: shared, b: shared })).toEqual({ a: { k: "v" }, b: { k: "v" } });
  });

  it("redactEvidence: referência circular vira [circular]", () => {
    const root: Record<string, unknown> = {};
    root.me = root;
    expect(redactEvidence(root)).toEqual({ me: "[circular]" });
  });
});

describe("sanitize: regressão de ReDoS (review da W1, 7.6)", () => {
  const MAX_MS = 100;
  const big = 200_000;

  function elapsedMs(fn: () => unknown): number {
    const started = performance.now();
    fn();
    return performance.now() - started;
  }

  it("redactUrl: segmento de path de 200 KB com eyJ repetido", () => {
    const url = "https://x.com/" + "eyJ".repeat(big / 3);
    expect(elapsedMs(() => redactUrl(url))).toBeLessThan(MAX_MS);
    expect(redactUrl(url)).toBe("[invalid-url]");
  });

  it("redactUrl: o mesmo ataque cabendo no limite de 16 KB é redigido inteiro e rápido", () => {
    const url = "https://x.com/" + "eyJ".repeat(5000);
    expect(elapsedMs(() => redactUrl(url))).toBeLessThan(MAX_MS);
    expect(redactUrl(url)).toBe("https://x.com/[redacted]");
  });

  it("redactUrl: query com chave de 10 KB e muitos pares", () => {
    expect(elapsedMs(() => redactUrl("https://x.com/?" + "k".repeat(10_000) + "=1"))).toBeLessThan(
      MAX_MS,
    );
    expect(redactUrl("https://x.com/?" + "k".repeat(10_000) + "=1")).toBe(
      "https://x.com/?[redacted]=[redacted]",
    );
    const many = "https://x.com/?" + "a=1&".repeat(4000);
    expect(elapsedMs(() => redactUrl(many))).toBeLessThan(MAX_MS);
  });

  it("redactUrl: limite exato de 16 KB ainda é processado, 16 KB + 1 não", () => {
    const base = "https://x.com/?q=";
    const ok = base + "a".repeat(16 * 1024 - base.length);
    expect(ok.length).toBe(16 * 1024);
    expect(redactUrl(ok)).toBe("https://x.com/?q=[redacted]");
    expect(redactUrl(ok + "a")).toBe("[invalid-url]");
  });

  it("redactUrl: segmento de exatamente 256 caracteres passa, 257 é redigido", () => {
    expect(redactUrl("https://x.com/" + "z".repeat(256))).toBe("https://x.com/" + "z".repeat(256));
    expect(redactUrl("https://x.com/" + "z".repeat(257))).toBe("https://x.com/[redacted]");
  });

  it.each([
    ["eyJ repetido", "eyJ".repeat(big / 3)],
    ["eyJ- repetido", "eyJ-".repeat(big / 4)],
    ["URL com eyJ repetido", "https://x.com/" + "eyJ".repeat(big / 3)],
    ["Bearer repetido", "Bearer ".repeat(big / 7)],
    ["cookie repetido", "cookie ".repeat(big / 7)],
    ["a@ repetido", "a@".repeat(big / 2)],
  ])("redactText: %s com 200 KB", (_name, input) => {
    expect(elapsedMs(() => redactText(input))).toBeLessThan(MAX_MS);
    expect(elapsedMs(() => redactText(input, { maxLength: 1_000_000 }))).toBeLessThan(MAX_MS);
  });

  it("redactText: maxLength pedido acima de 10000 é limitado a 10000", () => {
    expect(redactText("a ".repeat(50_000), { maxLength: 1_000_000 }).length).toBe(10_000);
    expect(redactText("a ".repeat(50_000), { maxLength: Infinity }).length).toBe(10_000);
  });

  it("redactText: maxLength inválido (NaN) volta ao padrão e negativo vira vazio", () => {
    expect(redactText("a ".repeat(5000), { maxLength: Number.NaN }).length).toBe(2000);
    expect(redactText("abc", { maxLength: -5 })).toBe("");
  });

  it("JWT colado depois de letra não é tratado como JWT próprio, mas o blob opaco ainda sai", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.dGVzdHNpZ25hdHVyZQ";
    expect(redactText(`x ${jwt} y`)).toBe("x [redacted] y");
    expect(redactText(`("${jwt}")`)).not.toContain("eyJ");
  });

  it("redactEvidence: bigint vira string e a saída aguenta JSON.stringify", () => {
    const out = redactEvidence({ n: 12345678901234567890n });
    expect(out).toEqual({ n: "12345678901234567890" });
    expect(() => JSON.stringify(out)).not.toThrow();
  });
});
