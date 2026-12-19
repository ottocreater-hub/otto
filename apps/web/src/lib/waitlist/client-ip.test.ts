import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

describe("clientIp", () => {
  it("sem a env (local): uma chave única", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9" }), undefined)).toBe("local");
    expect(clientIp(new Headers(), "")).toBe("local");
  });

  it("lê só o cabeçalho confiável e ignora x-forwarded-for", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.7",
      "x-forwarded-for": "1.2.3.4",
    });
    expect(clientIp(headers, "cf-connecting-ip")).toBe("203.0.113.7");
  });

  it("aceita IPv6 e normaliza para minúsculas", () => {
    expect(clientIp(new Headers({ "x-real": "2001:DB8::1" }), "x-real")).toBe("2001:db8::1");
  });

  it.each([
    ["ausente", new Headers()],
    ["lista de valores", new Headers({ h: "1.2.3.4, 5.6.7.8" })],
    ["texto qualquer", new Headers({ h: "not-an-ip" })],
    ["muito longo", new Headers({ h: "1".repeat(100) })],
  ])("cabeçalho %s cai em unknown", (_name, headers) => {
    expect(clientIp(headers, "h")).toBe("unknown");
  });
});
