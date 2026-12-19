import { describe, expect, it } from "vitest";

import type { DnsResolver } from "@dino/shared/server";

import { validateTarget } from "./validate-target";

const resolverFor =
  (table: Record<string, string[]>): DnsResolver =>
  async (host, family) => {
    const all = table[host];
    if (!all) throw Object.assign(new Error("nf"), { code: "ENOTFOUND" });
    return all.filter((ip) => (family === 4 ? !ip.includes(":") : ip.includes(":")));
  };

describe("validateTarget (L2)", () => {
  const resolver = resolverFor({
    "ok.example.test": ["93.184.216.34"],
    "loop.example.test": ["127.0.0.1"],
    "meta.example.test": ["169.254.169.254"],
    "lab.example.test": ["172.31.80.10"],
  });

  it("URL válida e IP público passa, com host e porta padrão", async () => {
    const result = await validateTarget("https://ok.example.test/x", { resolver });
    expect(result).toMatchObject({ ok: true, target: { host: "ok.example.test", port: 443 } });
    const http = await validateTarget("http://ok.example.test/", { resolver });
    expect(http).toMatchObject({ ok: true, target: { port: 80 } });
  });

  it.each([
    ["ftp://x.test/", "invalid_target"],
    ["file:///etc/passwd", "invalid_target"],
    ["abc", "invalid_target"],
    ["", "invalid_target"],
    ["https://localhost/", "target_blocked"],
    ["https://[::1]/", "target_blocked"],
    ["http://2130706433/", "target_blocked"],
    ["https://user:SENHA@ok.example.test/", "target_blocked"],
    ["https://ok.example.test:8443/", "target_blocked"],
    ["https://x.internal/", "target_blocked"],
  ])("%s => %s, sem consultar o DNS", async (url, code) => {
    const never: DnsResolver = async () => {
      throw new Error("DNS não deveria ser consultado");
    };
    const result = await validateTarget(url, { resolver: never });
    expect(result).toMatchObject({ ok: false, code });
  });

  it("nome que resolve para IP bloqueado => target_blocked", async () => {
    expect(await validateTarget("https://loop.example.test/", { resolver })).toMatchObject({
      ok: false,
      code: "target_blocked",
      reason: "blocked_ip",
    });
    expect(await validateTarget("https://meta.example.test/", { resolver })).toMatchObject({
      ok: false,
      code: "target_blocked",
    });
  });

  it("falha de DNS NÃO reprova o scan (o proxy decide)", async () => {
    const result = await validateTarget("https://nao-existe.example.test/", { resolver });
    expect(result.ok).toBe(true);
  });

  it("IP de laboratório só passa se estiver na lista exata de teste", async () => {
    const without = await validateTarget("https://lab.example.test/", { resolver });
    expect(without).toMatchObject({ ok: false, code: "target_blocked" });
    const withList = await validateTarget("https://lab.example.test/", {
      resolver,
      testAllowIps: ["172.31.80.10"],
    });
    expect(withList.ok).toBe(true);
    // a lista não libera outro IP privado nem loopback
    const other = await validateTarget("https://loop.example.test/", {
      resolver,
      testAllowIps: ["172.31.80.10"],
    });
    expect(other).toMatchObject({ ok: false, code: "target_blocked" });
  });
});
