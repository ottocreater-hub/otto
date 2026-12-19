import { describe, expect, it } from "vitest";

import { parseAllowCidrs, inAllowedCidrs } from "./cidr";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("usa padrões seguros sem variáveis (production, portas 80 e 443, sem CIDR)", () => {
    const result = loadConfig({});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.dinoEnv).toBe("production");
    expect([...result.config.allowedPorts].sort((a, b) => a - b)).toEqual([80, 443]);
    expect(result.config.allowCidrs).toEqual([]);
    expect(result.config.listenPort).toBe(3128);
    expect(result.config.denialLogMaxBytes).toBe(5 * 1024 * 1024);
  });

  it("EGRESS_DENIAL_LOG_MAX_BYTES: aceita valor no intervalo e recusa o resto", () => {
    const ok = loadConfig({ EGRESS_DENIAL_LOG_MAX_BYTES: "8192" });
    expect(ok.ok && ok.config.denialLogMaxBytes).toBe(8192);
    for (const bad of ["100", "abc", "-1", "2000000000"]) {
      expect(loadConfig({ EGRESS_DENIAL_LOG_MAX_BYTES: bad }).ok).toBe(false);
    }
  });

  it.each([
    ["development", { DINO_ENV: "development" }],
    ["production", { DINO_ENV: "production" }],
    ["ausente (vira production)", {}],
    ["TEST em maiúsculas", { DINO_ENV: "TEST" }],
    ["vazio", { DINO_ENV: "" }],
  ])("recusa EGRESS_TEST_ALLOW_CIDR com DINO_ENV %s", (_label, base) => {
    const result = loadConfig({ ...base, EGRESS_TEST_ALLOW_CIDR: "172.31.80.0/24" });
    expect(result.ok).toBe(false);
  });

  it("recusa EGRESS_TEST_ALLOW_CIDR mesmo vazio fora de test", () => {
    expect(loadConfig({ DINO_ENV: "production", EGRESS_TEST_ALLOW_CIDR: "" }).ok).toBe(false);
  });

  it("recusa CIDR vazio em test", () => {
    expect(loadConfig({ DINO_ENV: "test", EGRESS_TEST_ALLOW_CIDR: "" }).ok).toBe(false);
  });

  it("aceita CIDR de laboratório em test", () => {
    const result = loadConfig({ DINO_ENV: "test", EGRESS_TEST_ALLOW_CIDR: "172.31.80.0/24" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.allowCidrs).toHaveLength(1);
  });

  it("recusa DINO_ENV desconhecido, portas fora de 80/443 e números ruins", () => {
    expect(loadConfig({ DINO_ENV: "staging" }).ok).toBe(false);
    expect(loadConfig({ EGRESS_ALLOWED_PORTS: "443,22" }).ok).toBe(false);
    expect(loadConfig({ EGRESS_ALLOWED_PORTS: "8080" }).ok).toBe(false);
    expect(loadConfig({ EGRESS_LISTEN_PORT: "abc" }).ok).toBe(false);
    expect(loadConfig({ EGRESS_LISTEN_PORT: "0" }).ok).toBe(false);
    expect(loadConfig({ EGRESS_MAX_CONN: "-1" }).ok).toBe(false);
  });

  it("EGRESS_ALLOWED_PORTS=443 desliga HTTP em :80", () => {
    const result = loadConfig({ EGRESS_ALLOWED_PORTS: "443" });
    expect(result.ok && result.config.allowedPorts.has(80)).toBe(false);
  });

  it("a mensagem de erro não repete o valor da variável", () => {
    const result = loadConfig({ DINO_ENV: "production", EGRESS_TEST_ALLOW_CIDR: "10.9.8.7/24" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).not.toContain("10.9.8.7");
  });
});

describe("parseAllowCidrs", () => {
  it("aceita /24 IPv4, /120 IPv6 e listas", () => {
    expect(parseAllowCidrs("172.31.80.0/24").ok).toBe(true);
    expect(parseAllowCidrs("172.31.80.0/24, 172.31.81.0/25").ok).toBe(true);
    expect(parseAllowCidrs("fd12:3456:789a::/120").ok).toBe(true);
  });

  it.each([
    "172.31.0.0/16",
    "172.31.80.0/23",
    "0.0.0.0/0",
    "10.0.0.0/8",
    "fd12:3456:789a::/64",
    "::/0",
    "172.31.80.5/24", // bits fora do prefixo
    "172.31.80.0",
    "abc",
    "172.31.80.0/24,",
    "",
  ])("recusa %s", (cidr) => {
    expect(parseAllowCidrs(cidr).ok).toBe(false);
  });

  it.each([
    "127.0.0.0/24",
    "127.5.5.0/24",
    "169.254.169.0/24",
    "169.254.0.0/24",
    "100.64.0.0/24",
    "100.100.0.0/24",
    "224.0.0.0/24",
    "240.0.0.0/24",
    "255.255.255.0/24",
    "0.0.0.0/24",
    "::1/128",
    "fe80::/120",
    "fd00:ec2::/120",
    "::ffff:7f00:0/120",
  ])("recusa faixa sempre negada %s", (cidr) => {
    expect(parseAllowCidrs(cidr).ok).toBe(false);
  });

  it("inAllowedCidrs confere o endereço, não o texto", () => {
    const parsed = parseAllowCidrs("172.31.80.0/24");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(inAllowedCidrs("172.31.80.10", parsed.cidrs)).toBe(true);
    expect(inAllowedCidrs("172.31.81.10", parsed.cidrs)).toBe(false);
    expect(inAllowedCidrs("::ffff:172.31.80.10", parsed.cidrs)).toBe(false);
    expect(inAllowedCidrs("lixo", parsed.cidrs)).toBe(false);
    expect(inAllowedCidrs("172.31.80.10", [])).toBe(false);
  });
});
