import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("SessionGate do layout (app)", () => {
  const source = readFileSync(join(process.cwd(), "src/app/[locale]/(app)/layout.tsx"), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");

  it("sem usuário vai para a rota que limpa a sessão, nunca direto para /login", () => {
    expect(source).toContain("redirect(SESSION_EXPIRED_PATH)");
    expect(source).not.toMatch(/redirect\(["']\/login["']\)/);
  });
});
