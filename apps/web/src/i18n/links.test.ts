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
  it("nenhum <Link> com accountHref faz prefetch (o prefetch passaria pelo proxy que grava o cookie)", () => {
    const root = join(__dirname, "..");
    const offenders: string[] = [];
    for (const file of [...sources(join(root, "app")), ...sources(join(root, "components"))]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (
          line.includes("<Link") &&
          line.includes("accountHref(") &&
          !line.includes("prefetch={false}")
        ) {
          offenders.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
