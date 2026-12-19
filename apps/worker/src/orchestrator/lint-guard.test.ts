import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/**
 * Prova de que o orchestrator não consegue chamar `fetch` nem abrir sockets por conta própria
 * (plano W4: "um arquivo de prova com `fetch(` precisa falhar no lint").
 */
const cwd = fileURLToPath(new URL("../..", import.meta.url));
const eslint = new ESLint({ cwd });

async function messages(code: string, file = "src/orchestrator/proof.ts") {
  const [result] = await eslint.lintText(code, { filePath: `${cwd}/${file}` });
  return result?.messages.map((m) => `${m.ruleId}`) ?? [];
}

describe("lint do orchestrator", () => {
  it("fetch é proibido", async () => {
    expect(await messages('export const r = () => fetch("https://example.test");\n')).toContain(
      "no-restricted-globals",
    );
    expect(
      await messages('export const r = () => globalThis.fetch("https://example.test");\n'),
    ).toContain("no-restricted-properties");
  });

  it.each(["node:http", "node:https", "undici", "node:net", "node:tls", "node:dns", "axios"])(
    "importar %s é proibido",
    async (name) => {
      expect(await messages(`import * as m from "${name}";\nexport const x = m;\n`)).toContain(
        "no-restricted-imports",
      );
    },
  );

  it("fora de src/orchestrator a regra não vale (o browser-server precisa de rede)", async () => {
    expect(
      await messages(
        'import * as http from "node:http";\nexport const x = http;\n',
        "src/browser-server/proof.ts",
      ),
    ).not.toContain("no-restricted-imports");
  });
});
