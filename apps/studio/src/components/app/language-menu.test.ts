import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("seletor de idioma", () => {
  const source = readFileSync(join(__dirname, "language-menu.tsx"), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");

  it("não usa router.refresh/push (deixariam uma cópia oculta da página, com ids repetidos)", () => {
    expect(source).not.toMatch(/router\.(refresh|push|replace)/);
    expect(source).toContain("window.location.reload()");
    expect(source).toContain("window.location.href = ");
  });

  it("guarda o rascunho dos campos antes de trocar o idioma", () => {
    expect(source.indexOf("captureFormDraft()")).toBeGreaterThan(-1);
    expect(source.indexOf("captureFormDraft()")).toBeLessThan(
      source.indexOf("await setLocale(next)"),
    );
  });
});
