import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../../src", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}

// Montadas por partes para o próprio teste não casar com elas.
const FORBIDDEN = [
  ["service", "role"].join("_"),
  ["SUPABASE", "SECRET", "KEY"].join("_"),
  ["sb", "secret", ""].join("_"),
  ["SERVICE", "ROLE"].join("_"),
];

describe("apps/studio não usa secret key do Supabase", () => {
  it("nenhum arquivo de src/ menciona service role ou secret key", () => {
    const offenders = sourceFiles(SRC).filter((file) => {
      const text = readFileSync(file, "utf8");
      return FORBIDDEN.some((needle) => text.includes(needle));
    });
    expect(offenders).toEqual([]);
  });
});
