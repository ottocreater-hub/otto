import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_TIMEOUT_MS, loadConfig } from "./config.js";

const TOKEN = "dino_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("loadConfig", () => {
  it("usa localhost:3000 por padrão e exige o token", () => {
    expect(loadConfig({ DINO_TOKEN: TOKEN })).toMatchObject({
      apiUrl: "http://localhost:3000",
      token: TOKEN,
    });
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({ DINO_TOKEN: "   " })).toThrow(ConfigError);
  });

  it("recusa token com formato errado sem repeti-lo na mensagem", () => {
    const bad = "dino_curto";
    try {
      loadConfig({ DINO_TOKEN: bad });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain(bad);
    }
  });

  it("só aceita http em loopback; fora dele exige https", () => {
    expect(() => loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "http://example.test" })).toThrow(
      /https/,
    );
    expect(loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "https://example.test/x" }).apiUrl).toBe(
      "https://example.test",
    );
    expect(loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "http://127.0.0.1:3000" }).apiUrl).toBe(
      "http://127.0.0.1:3000",
    );
  });

  it("recusa credenciais na URL e esquemas estranhos", () => {
    expect(() =>
      loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "https://u:p@example.test" }),
    ).toThrow(ConfigError);
    expect(() => loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "file:///etc/passwd" })).toThrow(
      ConfigError,
    );
    expect(() => loadConfig({ DINO_TOKEN: TOKEN, DINO_API_URL: "nao-e-url" })).toThrow(ConfigError);
  });

  it("não depende de nenhuma chave do Supabase", () => {
    const cfg = loadConfig({
      DINO_TOKEN: TOKEN,
      DINO_SUPABASE_PUBLISHABLE_KEY: "x",
      SUPABASE_SECRET_KEY: "y",
    });
    expect(JSON.stringify(cfg)).not.toMatch(/supabase|secret/i);
  });

  it("usa 30 s de timeout por padrão e aceita ajuste entre 1 s e 60 s", () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(30_000);
    expect(loadConfig({ DINO_TOKEN: TOKEN }).timeoutMs).toBe(30_000);
    expect(loadConfig({ DINO_TOKEN: TOKEN, DINO_TIMEOUT_MS: "5000" }).timeoutMs).toBe(5_000);
    expect(loadConfig({ DINO_TOKEN: TOKEN, DINO_TIMEOUT_MS: "60000" }).timeoutMs).toBe(60_000);
    for (const bad of ["999", "60001", "abc", "-5"]) {
      expect(loadConfig({ DINO_TOKEN: TOKEN, DINO_TIMEOUT_MS: bad }).timeoutMs).toBe(30_000);
    }
  });
});
