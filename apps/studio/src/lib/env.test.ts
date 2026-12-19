import { afterEach, describe, expect, it, vi } from "vitest";

/** `env.ts` lê `process.env` no import (o Next troca o valor no bundle): recarrega o módulo a cada caso. */
async function siteUrlWith(value: string | undefined): Promise<string> {
  vi.resetModules();
  if (value === undefined) vi.stubEnv("NEXT_PUBLIC_SITE_URL", undefined as unknown as string);
  else vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
  const { getSiteUrl } = await import("./env");
  return getSiteUrl();
}

describe("getSiteUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "", "   "])(
    "%j (ausente ou vazia) cai no localhost de dev",
    async (value) => {
      const url = await siteUrlWith(value);
      expect(url).toBe("http://localhost:3000");
      expect(() => new URL(url)).not.toThrow();
    },
  );

  it("usa a variável e tira as barras finais", async () => {
    expect(await siteUrlWith("https://dino.example.test//")).toBe("https://dino.example.test");
  });
});
