import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx$/.test(name) ? [path] : [];
  });
}

describe("links /{idioma}/login|signup|dashboard", () => {
  it("esses links são <a>: pela navegação do cliente o proxy não grava o idioma escolhido", () => {
    const root = join(__dirname, "..");
    const offenders: string[] = [];
    for (const file of [...sources(join(root, "app")), ...sources(join(root, "components"))]) {
      const source = readFileSync(file, "utf8");
      if (!source.includes("accountHref(")) continue;
      // Também pega o href guardado numa constante: `const signup = accountHref(...)`.
      const names = [...source.matchAll(/const (\w+) = accountHref\(/g)].map((match) => match[1]);
      source.split("\n").forEach((line, i) => {
        const account =
          line.includes("accountHref(") || names.some((name) => line.includes(`href={${name}}`));
        if (line.includes("<Link") && account) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
