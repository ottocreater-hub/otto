import { describe, expect, it } from "vitest";
import { createLogger, redactSecrets } from "./logger.js";

const TOKEN = "dino_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("logger", () => {
  it("troca o token e cabeçalhos Authorization por [redacted]", () => {
    const lines: string[] = [];
    const log = createLogger([TOKEN], (l) => lines.push(l));
    log.info("req", {
      url: `http://x/?t=${TOKEN}`,
      header: `Authorization: Bearer ${TOKEN}`,
      other: "Bearer abc.def",
    });
    const out = lines.join("");
    expect(out).not.toContain(TOKEN);
    expect(out).not.toContain("abc.def");
    expect(out).toContain("[redacted]");
  });

  it("não quebra com campos circulares", () => {
    const lines: string[] = [];
    const a: Record<string, unknown> = {};
    a.self = a;
    createLogger([TOKEN], (l) => lines.push(l)).error("x", a);
    expect(lines[0]).toContain('"message":"x"');
  });

  it("ignora segredos curtos demais para não destruir o log", () => {
    expect(redactSecrets("abc abc", ["abc"])).toBe("abc abc");
  });
});
