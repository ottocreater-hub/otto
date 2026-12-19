import { describe, expect, it } from "vitest";

import { caseLabel, runnableCases } from "../test-support/ssrf-fixture";
import { defaultResolver, resolveAndCheck, type DnsFamily, type DnsResolver } from "./dns-check";

type Behaviour = string[] | { error: string } | { hangMs: number } | { throws: string } | undefined;

function code(error: string): Error {
  return Object.assign(new Error(`dns ${error}`), { code: error });
}

function behave(behaviour: Behaviour): Promise<string[]> {
  if (Array.isArray(behaviour)) return Promise.resolve(behaviour);
  if (behaviour && "error" in behaviour) return Promise.reject(code(behaviour.error));
  if (behaviour && "throws" in behaviour) return Promise.reject(new Error(behaviour.throws));
  if (behaviour && "hangMs" in behaviour) {
    return new Promise((resolve) => setTimeout(() => resolve([]), behaviour.hangMs).unref());
  }
  return Promise.resolve([]);
}

function fixtureResolver(
  spec: { A?: Behaviour; AAAA?: Behaviour },
  calls: Record<number, number>,
): DnsResolver {
  return (_host, family) => {
    calls[family] = (calls[family] ?? 0) + 1;
    return behave(family === 4 ? spec.A : spec.AAAA);
  };
}

describe("matriz Q1: resolveAndCheck", () => {
  for (const c of runnableCases("dns")) {
    it(caseLabel(c), async () => {
      const calls: Record<number, number> = {};
      const spec = c.resolver as { A?: Behaviour; AAAA?: Behaviour };
      const options = (c.options ?? {}) as { timeoutMs?: number };
      const expected = c.expect as {
        ok: boolean;
        addresses?: string[];
        reason?: string;
        maxElapsedMs?: number;
        maxResolverCallsPerFamily?: number;
      };

      const started = Date.now();
      const result = await resolveAndCheck(c.host as string, {
        resolver: fixtureResolver(spec, calls),
        ...options,
      });
      const elapsed = Date.now() - started;

      expect(result.ok).toBe(expected.ok);
      if (result.ok) expect(result.addresses).toEqual(expected.addresses);
      else expect(result.reason).toBe(expected.reason);
      if (expected.maxElapsedMs !== undefined) expect(elapsed).toBeLessThan(expected.maxElapsedMs);
      if (expected.maxResolverCallsPerFamily !== undefined) {
        expect(calls[4]).toBeLessThanOrEqual(expected.maxResolverCallsPerFamily);
        expect(calls[6]).toBeLessThanOrEqual(expected.maxResolverCallsPerFamily);
      }
    });
  }
});

describe("resolveAndCheck: casos extras", () => {
  const resolverOf =
    (a: () => Promise<string[]>, aaaa: () => Promise<string[]>): DnsResolver =>
    (_h, family) =>
      family === 4 ? a() : aaaa();

  it("IP bloqueado em uma família vence a falha da outra", async () => {
    const resolver = resolverOf(
      () => Promise.resolve(["127.0.0.1"]),
      () => Promise.reject(code("SERVFAIL")),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "blocked_ip",
    });
  });

  it("um IP privado no meio de vários públicos bloqueia tudo", async () => {
    const resolver = resolverOf(
      () => Promise.resolve(["8.8.8.8", "10.0.0.1"]),
      () => Promise.resolve([]),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "blocked_ip",
    });
  });

  it("resolver que lança de forma síncrona vira dns_failed", async () => {
    const resolver: DnsResolver = () => {
      throw new Error("boom");
    };
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "dns_failed",
    });
  });

  it("erro com código de timeout vira dns_timeout", async () => {
    const resolver = resolverOf(
      () => Promise.reject(code("ETIMEOUT")),
      () => Promise.reject(code("ENODATA")),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "dns_timeout",
    });
  });

  it("ENODATA nas duas famílias vira no_addresses", async () => {
    const resolver = resolverOf(
      () => Promise.reject(code("ENODATA")),
      () => Promise.reject(code("ENODATA")),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "no_addresses",
    });
  });

  it("listas vazias nas duas famílias viram no_addresses", async () => {
    const resolver = resolverOf(
      () => Promise.resolve([]),
      () => Promise.resolve([]),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "no_addresses",
    });
  });

  it("ENOTFOUND nas duas famílias vira dns_failed", async () => {
    const resolver = resolverOf(
      () => Promise.reject(code("ENOTFOUND")),
      () => Promise.reject(code("ENOTFOUND")),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "dns_failed",
    });
  });

  it("rejeição sem código (valor qualquer) vira dns_failed", async () => {
    const resolver = resolverOf(
      () => Promise.reject("texto"),
      () => Promise.reject(null),
    );
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "dns_failed",
    });
  });

  it("resolver que devolve algo que não é lista é tratado como vazio", async () => {
    const resolver = (() => Promise.resolve("1.2.3.4")) as unknown as DnsResolver;
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "no_addresses",
    });
  });

  it("AAAA lento com A válido: devolve só o A depois do timeout", async () => {
    const resolver: DnsResolver = (_h, family: DnsFamily) =>
      family === 4 ? Promise.resolve(["93.184.216.34"]) : new Promise(() => undefined);
    const result = await resolveAndCheck("x.com", { resolver, timeoutMs: 30 });
    expect(result).toEqual({ ok: true, addresses: ["93.184.216.34"] });
  });
});

describe("resolveAndCheck: isAddressAllowed", () => {
  const resolver: DnsResolver = (_h, family) =>
    family === 4 ? Promise.resolve(["172.31.80.10"]) : Promise.reject(code("ENODATA"));

  it("padrão: IP privado é bloqueado", async () => {
    expect(await resolveAndCheck("x.com", { resolver })).toEqual({
      ok: false,
      reason: "blocked_ip",
    });
  });

  it("o gancho pode liberar um IP específico", async () => {
    const result = await resolveAndCheck("x.com", {
      resolver,
      isAddressAllowed: (address) => address === "172.31.80.10",
    });
    expect(result).toEqual({ ok: true, addresses: ["172.31.80.10"] });
  });

  it("o gancho também pode negar um IP público", async () => {
    const pub: DnsResolver = () => Promise.resolve(["8.8.8.8"]);
    const result = await resolveAndCheck("x.com", { resolver: pub, isAddressAllowed: () => false });
    expect(result).toEqual({ ok: false, reason: "blocked_ip" });
  });
});

describe("defaultResolver", () => {
  it("resolve localhost pelo DNS do sistema (família 4)", async () => {
    const addresses = await defaultResolver("localhost", 4);
    expect(addresses).toContain("127.0.0.1");
  });

  it("o padrão de resolveAndCheck usa o resolver do sistema e bloqueia loopback", async () => {
    expect(await resolveAndCheck("localhost")).toEqual({ ok: false, reason: "blocked_ip" });
  });
});
