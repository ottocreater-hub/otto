import type { DnsResolver } from "@dino/shared/server";
import { describe, expect, it, vi } from "vitest";

import { parseAllowCidrs } from "./cidr";
import { decideTarget } from "./decide";

function resolverFor(table: Record<string, { 4?: string[]; 6?: string[] }>): DnsResolver {
  return async (host, family) => {
    const entry = table[host];
    if (!entry) throw Object.assign(new Error("nx"), { code: "ENOTFOUND" });
    return entry[family] ?? [];
  };
}

const lab = parseAllowCidrs("172.31.80.0/24");
if (!lab.ok) throw new Error("fixture");

const base = { dnsTimeoutMs: 200, allowCidrs: [] as const };

describe("decideTarget: literais", () => {
  it.each([
    "2130706433",
    "0x7f000001",
    "017700000001",
    "127.1",
    "0x7f.0.0.1",
    "0177.0.0.1",
    "1.2.3",
    "1.2.3.4.5",
    "4294967296",
  ])("nega literal numérico não canônico %s", async (host) => {
    const resolver = vi.fn();
    const result = await decideTarget(host, { ...base, resolver });
    expect(result).toEqual({ action: "deny", reason: "ip_literal_non_canonical" });
    expect(resolver).not.toHaveBeenCalled();
  });

  it.each(["127.0.0.1", "10.1.2.3", "169.254.169.254", "100.64.0.1", "168.63.129.16", "0.0.0.0"])(
    "nega IPv4 não público %s",
    async (host) => {
      expect(await decideTarget(host, base)).toEqual({ action: "deny", reason: "blocked_ip" });
    },
  );

  it.each([
    "::1",
    "fe80::1",
    "fd00:ec2::254",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::",
    "2002::1",
  ])("nega IPv6 %s", async (host) => {
    expect((await decideTarget(host, base)).action).toBe("deny");
  });

  it("IPv6 com zone id é não canônico", async () => {
    expect(await decideTarget("fe80::1%eth0", base)).toEqual({
      action: "deny",
      reason: "ip_literal_non_canonical",
    });
  });

  it("aceita IP público canônico, sem DNS", async () => {
    const resolver = vi.fn();
    expect(await decideTarget("1.1.1.1", { ...base, resolver })).toEqual({
      action: "allow",
      addresses: ["1.1.1.1"],
    });
    expect(await decideTarget("2606:4700:4700::1111", base)).toEqual({
      action: "allow",
      addresses: ["2606:4700:4700::1111"],
    });
    expect(resolver).not.toHaveBeenCalled();
  });

  it("CIDR de laboratório só libera dentro da faixa", async () => {
    const ctx = { ...base, allowCidrs: lab.cidrs };
    expect((await decideTarget("172.31.80.10", ctx)).action).toBe("allow");
    expect((await decideTarget("172.31.81.10", ctx)).action).toBe("deny");
    expect((await decideTarget("10.250.0.10", ctx)).action).toBe("deny");
    expect((await decideTarget("169.254.169.254", ctx)).action).toBe("deny");
  });
});

describe("decideTarget: nomes", () => {
  it.each([
    "localhost",
    "fake-internal",
    "egress-proxy",
    "browser",
    "orchestrator",
    "a.localhost",
    "x.internal",
    "x.local",
    "x.home.arpa",
  ])("nega %s sem consultar DNS", async (host) => {
    const resolver = vi.fn();
    const result = await decideTarget(host, { ...base, resolver });
    expect(result.action).toBe("deny");
    expect(resolver).not.toHaveBeenCalled();
  });

  it.each(["a..b.com", "exa mple.com", "ex@mple.com", `${"a".repeat(64)}.com`, ".", ""])(
    "nega nome inválido %j",
    async (host) => {
      const result = await decideTarget(host, base);
      expect(result.action).toBe("deny");
    },
  );

  it("normaliza maiúsculas e UM ponto final", async () => {
    const resolver = vi.fn(resolverFor({ "public.dino-lab.test": { 4: ["8.8.8.8"] } }));
    expect(await decideTarget("PUBLIC.dino-lab.test.", { ...base, resolver })).toEqual({
      action: "allow",
      addresses: ["8.8.8.8"],
    });
    expect(await decideTarget("public.dino-lab.test..", { ...base, resolver })).toEqual({
      action: "deny",
      reason: "hostname_invalid",
    });
  });

  it("nega se QUALQUER IP resolvido não é público (multi-A)", async () => {
    const resolver = resolverFor({
      "multi.dino-lab.test": { 4: ["8.8.8.8", "10.0.0.5"] },
      "v6.dino-lab.test": { 4: ["8.8.8.8"], 6: ["fe80::1"] },
      "loop.dino-lab.test": { 4: ["127.0.0.1"] },
      "meta.dino-lab.test": { 4: ["169.254.169.254"] },
    });
    for (const host of ["multi", "v6", "loop", "meta"]) {
      expect(await decideTarget(`${host}.dino-lab.test`, { ...base, resolver })).toEqual({
        action: "deny",
        reason: "blocked_ip",
      });
    }
  });

  it("permite IP do CIDR de laboratório vindo do DNS, mas só ele", async () => {
    const resolver = resolverFor({
      "public.dino-lab.test": { 4: ["172.31.80.10"] },
      "mix.dino-lab.test": { 4: ["172.31.80.10", "10.250.0.10"] },
    });
    const ctx = { ...base, resolver, allowCidrs: lab.cidrs };
    expect((await decideTarget("public.dino-lab.test", ctx)).action).toBe("allow");
    expect((await decideTarget("mix.dino-lab.test", ctx)).action).toBe("deny");
    expect((await decideTarget("public.dino-lab.test", { ...base, resolver })).action).toBe("deny");
  });

  it("falha de DNS não é negação de política", async () => {
    const resolver = resolverFor({});
    expect(await decideTarget("nx.dino-lab.test", { ...base, resolver })).toEqual({
      action: "error",
      status: 502,
      reason: "dns_failed",
    });
    const empty = resolverFor({ "empty.dino-lab.test": {} });
    expect(await decideTarget("empty.dino-lab.test", { ...base, resolver: empty })).toMatchObject({
      action: "error",
      reason: "no_addresses",
    });
  });

  it("DNS lento vira 504", async () => {
    const slow: DnsResolver = () => new Promise(() => undefined);
    expect(
      await decideTarget("slow.dino-lab.test", { ...base, resolver: slow, dnsTimeoutMs: 50 }),
    ).toEqual({
      action: "error",
      status: 504,
      reason: "dns_timeout",
    });
  });

  it("consulta no máximo uma vez A e uma vez AAAA por decisão", async () => {
    const resolver = vi.fn(
      resolverFor({ "ok.dino-lab.test": { 4: ["8.8.8.8"], 6: ["2606:4700::1"] } }),
    );
    await decideTarget("ok.dino-lab.test", { ...base, resolver });
    expect(resolver).toHaveBeenCalledTimes(2);
  });
});
