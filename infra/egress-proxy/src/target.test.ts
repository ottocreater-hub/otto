import { describe, expect, it } from "vitest";

import { hostHeaderFor, parseAbsoluteTarget, parseConnectTarget } from "./target";

describe("parseConnectTarget", () => {
  it("lê host:porta e IPv6 entre colchetes", () => {
    expect(parseConnectTarget("Example.COM:443")).toEqual({ host: "example.com", port: 443 });
    expect(parseConnectTarget("[2606:4700::1111]:443")).toEqual({
      host: "2606:4700::1111",
      port: 443,
    });
    expect(parseConnectTarget("1.1.1.1:443")).toEqual({ host: "1.1.1.1", port: 443 });
  });

  it.each([
    "",
    "example.com",
    "example.com:0",
    "example.com:65536",
    "example.com:99999999",
    "example.com:443\r\nHost: x",
    "example.com :443",
    "user@example.com:443",
    "exa mple.com:443",
    "[::1:443",
    "::1:443",
    "http://example.com:443",
    "example.com:44a",
    `${"a".repeat(400)}.com:443`,
  ])("rejeita %j", (value) => {
    expect(parseConnectTarget(value)).toBeNull();
  });
});

describe("parseAbsoluteTarget", () => {
  it("aceita http absoluto e reescreve o caminho", () => {
    expect(parseAbsoluteTarget("http://Example.com/a/b?x=1")).toEqual({
      kind: "ok",
      host: "example.com",
      port: 80,
      path: "/a/b?x=1",
    });
    expect(parseAbsoluteTarget("http://example.com")).toMatchObject({ path: "/" });
    expect(parseAbsoluteTarget("http://example.com?q=1")).toMatchObject({ path: "/?q=1" });
    expect(parseAbsoluteTarget("HTTP://example.com:8080/")).toMatchObject({ port: 8080 });
  });

  it("separa userinfo, que será negado", () => {
    expect(parseAbsoluteTarget("http://user:pass@example.com/")).toMatchObject({
      kind: "userinfo",
    });
    expect(parseAbsoluteTarget("http://a@b@example.com/")).toMatchObject({
      kind: "userinfo",
      host: "example.com",
    });
  });

  it.each([
    "/",
    "/path",
    "https://example.com/",
    "ftp://example.com/",
    "http:///x",
    "http://",
    "http://exa mple.com/",
    "http://example.com/\r\nX: y",
    "http://example.com:0/",
    "http://example.com:70000/",
    "http://exam\\ple.com/",
    "*",
  ])("rejeita %j", (value) => {
    expect(parseAbsoluteTarget(value).kind).toBe("bad");
  });
});

describe("hostHeaderFor", () => {
  it("omite :80 e coloca colchetes em IPv6", () => {
    expect(hostHeaderFor("example.com", 80)).toBe("example.com");
    expect(hostHeaderFor("example.com", 8080)).toBe("example.com:8080");
    expect(hostHeaderFor("2606::1", 80)).toBe("[2606::1]");
  });
});
