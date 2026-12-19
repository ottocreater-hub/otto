import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../../next.config";
import { assertSiteUrl } from "../../site-url-check";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("assertSiteUrl", () => {
  it.each(["https://dino.example", "https://dino.example/", "http://localhost:3000"])(
    "aceita %s",
    (value) => {
      expect(() => assertSiteUrl(value)).not.toThrow();
    },
  );

  it.each([
    undefined,
    "",
    "   ",
    "dino.example",
    "/relativa",
    "ftp://dino.example",
    "javascript:1",
  ])("recusa %j", (value) => {
    expect(() => assertSiteUrl(value)).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("next.config: checagem só no build de produção", () => {
  it("o build de produção falha sem NEXT_PUBLIC_SITE_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(() => config("phase-production-build")).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it("o build de produção passa com a variável definida", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://dino.example");
    expect(() => config("phase-production-build")).not.toThrow();
  });

  it("next dev e next start seguem sem a variável", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(() => config("phase-development-server")).not.toThrow();
    expect(() => config("phase-production-server")).not.toThrow();
  });
});
