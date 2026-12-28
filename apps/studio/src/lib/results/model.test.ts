import { describe, expect, it } from "vitest";
import { httpsUrl, parseResultNumber } from "./model";

describe("parseResultNumber", () => {
  it("vazio é nulo e zero é zero", () => {
    expect(parseResultNumber("  ")).toEqual({ ok: true, value: null });
    expect(parseResultNumber("0")).toEqual({ ok: true, value: 0 });
  });

  it.each(["12300", "12.300", "12,300", "12 300", "12\u202f300"])("aceita %j", (text) => {
    expect(parseResultNumber(text)).toEqual({ ok: true, value: 12300 });
  });

  it.each(["-1", "1.5", "0.123", "0,500", "12,30", "1.234,567", "abc", "1e3", "1.000.000.000.001"])(
    "recusa %j",
    (text) => {
      expect(parseResultNumber(text)).toEqual({ ok: false });
    },
  );
});

describe("httpsUrl", () => {
  it("aceita https e apara as bordas", () => {
    expect(httpsUrl(" https://example.test/p/1?a=b ")).toBe("https://example.test/p/1?a=b");
    expect(httpsUrl("HTTPS://example.test")).toBe("https://example.test");
  });

  it.each([
    "http://example.test",
    "javascript:alert(1)",
    "data:text/html,x",
    "https://exa mple.test",
    "https://",
    "example.test",
    "",
    `https://example.test/${"a".repeat(2000)}`,
  ])("recusa %j", (text) => {
    expect(httpsUrl(text)).toBeNull();
  });
});
