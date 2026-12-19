import { describe, expect, it } from "vitest";
import { assertLocalAddress, assertNoSecretEnv, ConfigError, loadConfig } from "./config.js";

const WS = "a".repeat(43);
const base = {
  BROWSER_BIND_HOST: "172.31.60.2",
  BROWSER_SERVER_PORT: "9323",
  BROWSER_WS_PATH: WS,
  EGRESS_PROXY_URL: "http://172.31.70.2:3128",
};

function load(over: Record<string, string | undefined> = {}) {
  return loadConfig({ ...base, ...over });
}

describe("loadConfig", () => {
  it("aceita a configuração mínima válida", () => {
    expect(load()).toEqual({
      bindHost: "172.31.60.2",
      port: 9323,
      wsPath: WS,
      proxyUrl: "http://172.31.70.2:3128",
    });
  });

  it.each(["BROWSER_BIND_HOST", "BROWSER_SERVER_PORT", "BROWSER_WS_PATH", "EGRESS_PROXY_URL"])(
    "recusa quando %s falta ou está vazia",
    (name) => {
      expect(() => load({ [name]: undefined })).toThrow(ConfigError);
      expect(() => load({ [name]: "  " })).toThrow(ConfigError);
    },
  );

  it.each([
    "0.0.0.0",
    "::",
    "[::]",
    "127.0.0.1",
    "127.5.5.5",
    "::1",
    "[::1]",
    "::ffff:127.0.0.1",
    "::ffff:0.0.0.0",
    "localhost",
    "browser",
    "224.0.0.1",
    "255.255.255.255",
    "0177.0.0.1",
    "2130706433",
  ])("recusa BROWSER_BIND_HOST=%s", (host) => {
    expect(() => load({ BROWSER_BIND_HOST: host })).toThrow(ConfigError);
  });

  it("exige que o bind esteja em BROWSER_CONTROL_CIDR quando definida", () => {
    expect(load({ BROWSER_CONTROL_CIDR: "172.31.60.0/24" }).bindHost).toBe("172.31.60.2");
    expect(() => load({ BROWSER_CONTROL_CIDR: "172.31.61.0/24" })).toThrow(
      /fora de BROWSER_CONTROL_CIDR/,
    );
    expect(() => load({ BROWSER_CONTROL_CIDR: "lixo" })).toThrow(/inválida/);
  });

  it.each(["80", "1023", "65536", "abc", "9323.5", "-1", "0x2000"])(
    "recusa BROWSER_SERVER_PORT=%s",
    (port) => {
      expect(() => load({ BROWSER_SERVER_PORT: port })).toThrow(ConfigError);
    },
  );

  it.each([
    "curto",
    "a".repeat(42),
    "/" + "a".repeat(43),
    "a".repeat(42) + "!",
    "a".repeat(42) + "/",
    "a".repeat(129),
    "a".repeat(40) + " bcd",
  ])("recusa BROWSER_WS_PATH fraco ou malformado", (value) => {
    expect(() => load({ BROWSER_WS_PATH: value })).toThrow(ConfigError);
  });

  it("aceita 32 bytes em hex (64 caracteres) e em base64url (43)", () => {
    expect(load({ BROWSER_WS_PATH: "0123456789abcdef".repeat(4) }).wsPath).toHaveLength(64);
    expect(load({ BROWSER_WS_PATH: "A-_".repeat(15) }).wsPath).toHaveLength(45);
  });

  it("nunca coloca o valor de BROWSER_WS_PATH na mensagem de erro", () => {
    const secret = "segredo-curto!";
    try {
      load({ BROWSER_WS_PATH: secret });
      expect.unreachable();
    } catch (error) {
      expect(String((error as Error).message)).not.toContain(secret);
    }
  });

  it.each([
    "https://172.31.70.2:3128",
    "socks5://172.31.70.2:1080",
    "http://user:pass@172.31.70.2:3128",
    "http://egress-proxy:3128",
    "http://127.0.0.1:3128",
    "http://localhost:3128",
    "http://0.0.0.0:3128",
    "http://172.31.70.2",
    "http://172.31.70.2:3128/x",
    "http://172.31.70.2:3128/?a=1",
    "172.31.70.2:3128",
    "nao-e-url",
  ])("recusa EGRESS_PROXY_URL=%s", (url) => {
    expect(() => load({ EGRESS_PROXY_URL: url })).toThrow(ConfigError);
  });
});

describe("assertNoSecretEnv", () => {
  it("passa com o ambiente mínimo do browser", () => {
    expect(() =>
      assertNoSecretEnv({
        ...base,
        PATH: "/usr/bin",
        HOME: "/home/pwuser",
        NODE_ENV: "production",
      }),
    ).not.toThrow();
  });

  it.each([
    "SUPABASE_SERVICE_ROLE_KEY",
    "OPENAI_API_KEY",
    "GITHUB_TOKEN",
    "DB_PASSWORD",
    "client_secret",
    "AWS_CREDENTIAL",
  ])("recusa %s", (name) => {
    expect(() => assertNoSecretEnv({ ...base, [name]: "x" })).toThrow(new RegExp(name));
  });
});

describe("assertLocalAddress", () => {
  it("aceita um IP de interface local e recusa um IP estranho", () => {
    const nics = {
      eth0: [{ address: "172.31.60.2" }],
      eth1: [{ address: "172.31.70.4" }],
      lo: undefined,
    };
    expect(() => assertLocalAddress("172.31.60.2", nics)).not.toThrow();
    expect(() => assertLocalAddress("172.31.60.9", nics)).toThrow(ConfigError);
  });
});
