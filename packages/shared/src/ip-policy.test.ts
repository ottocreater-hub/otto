import { describe, expect, it } from "vitest";

import { classifyIp, isPublicIp } from "./ip-policy";
import { caseLabel, runnableCases } from "./test-support/ssrf-fixture";

describe("matriz Q1: classifyIp", () => {
  for (const c of runnableCases("ip")) {
    it(caseLabel(c), () => {
      const result = classifyIp(c.input);
      expect(result.allowed).toBe(c.allowed);
      expect(isPublicIp(c.input)).toBe(c.allowed);
    });
  }
});

describe("classifyIp: entradas fora do formato", () => {
  it.each([undefined, null, 42, {}, [], ""])("rejeita %j sem lançar", (value) => {
    expect(classifyIp(value)).toEqual({ allowed: false, reason: "invalid_format" });
  });

  it("rejeita texto longo demais", () => {
    expect(classifyIp("1".repeat(100)).allowed).toBe(false);
  });

  it("devolve o motivo de bloqueio", () => {
    expect(classifyIp("127.0.0.1")).toMatchObject({ allowed: false });
    expect(classifyIp("8.8.8.8")).toEqual({ allowed: true });
  });
});
