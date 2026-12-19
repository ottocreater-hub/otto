import { describe, expect, it } from "vitest";

import { isBlockedHostname, parseTargetUrl, TARGET_URL_POLICY } from "./url-policy";
import { caseLabel, materialize, runnableCases } from "./test-support/ssrf-fixture";

describe("matriz Q1: parseTargetUrl", () => {
  for (const c of runnableCases("url")) {
    it(caseLabel(c), () => {
      const input = materialize(c.input);
      const result =
        c.options === undefined
          ? parseTargetUrl(input as string)
          : parseTargetUrl(input as string, c.options as { allowHttp?: boolean });
      expect(result.ok).toBe(c.ok);
      if (result.ok) {
        if (c.href !== undefined) expect(result.href).toBe(c.href);
      } else if (c.reason !== undefined) {
        expect(result.reason).toBe(c.reason);
      }
    });
  }
});

describe("parseTargetUrl: política única", () => {
  it("TARGET_URL_POLICY é aceita pela função", () => {
    expect(parseTargetUrl("http://example.com", TARGET_URL_POLICY).ok).toBe(true);
  });

  it("sem opções, http é recusado (padrão da função é false)", () => {
    expect(parseTargetUrl("http://example.com")).toMatchObject({
      ok: false,
      reason: "scheme_not_allowed",
    });
  });

  it.each([undefined, null, 42, {}, []])("entrada %j não lança", (value) => {
    expect(parseTargetUrl(value as unknown as string)).toMatchObject({
      ok: false,
      reason: "invalid_url",
    });
  });

  it("remove fragmento da URL normalizada", () => {
    const result = parseTargetUrl("https://example.com/p#frag");
    expect(result).toMatchObject({ ok: true, href: "https://example.com/p" });
  });
});

describe("isBlockedHostname", () => {
  it.each([
    "localhost",
    "app.localhost",
    "printer.local",
    "db.internal",
    "router.lan",
    "home.arpa",
    "x.home.arpa",
  ])("bloqueia %s", (host) => expect(isBlockedHostname(host)).toBe(true));

  it.each(["example.com", "localhost.example.com", "mylocal.com"])("libera %s", (host) =>
    expect(isBlockedHostname(host)).toBe(false),
  );
});
