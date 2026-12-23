import { describe, expect, it } from "vitest";
import { PRODUCTION_STORAGE_ORIGIN, PRODUCTION_URL, resolveConfig } from "./config";

describe("endereço do aplicativo", () => {
  it("abre o Otto de produção em /today", () => {
    expect(resolveConfig()).toEqual({
      appOrigin: PRODUCTION_URL,
      startUrl: `${PRODUCTION_URL}/today`,
      storageOrigins: [PRODUCTION_STORAGE_ORIGIN],
    });
  });

  it.each(["http://localhost:3000", "http://127.0.0.1:3000/x", "http://[::1]:3000"])(
    "aceita %s para testes",
    (value) => {
      const config = resolveConfig(value);
      expect(config.appOrigin).toBe(new URL(value).origin);
      expect(config.startUrl).toBe(`${config.appOrigin}/today`);
    },
  );

  it.each([
    "https://evil.example",
    "http://localhost.evil.example",
    "http://localhost@evil.example",
    "file:///etc/hosts",
    "ftp://localhost",
    "não é url",
    "",
  ])("ignora %j", (value) => {
    expect(resolveConfig(value).appOrigin).toBe(PRODUCTION_URL);
  });
});
