import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig } from "./config";

const WS_PATH = "a".repeat(43);
const base = {
  DINO_ENV: "development",
  SUPABASE_URL: "http://host.docker.internal:54321",
  SUPABASE_SECRET_KEY: "sb_secret_TESTONLY00000000",
  WORKER_ID: "worker-1",
  BROWSER_WS_ENDPOINT: `ws://10.0.0.2:3000/${WS_PATH}`,
};

describe("loadConfig", () => {
  it("aceita o mínimo e aplica padrões", () => {
    const config = loadConfig(base);
    expect(config.dinoEnv).toBe("development");
    expect(config.artifactsBucket).toBe("scan-artifacts");
    expect(config.leaseSeconds).toBe(90);
    expect(config.navTimeoutMs).toBe(30_000);
    expect(config.testAllowIps).toEqual([]);
  });

  it("falha fechada: cada variável obrigatória ausente derruba a partida, citando só o nome", () => {
    for (const name of Object.keys(base)) {
      if (name === "DINO_ENV") continue;
      const env: Record<string, string | undefined> = { ...base };
      delete env[name];
      expect(() => loadConfig(env)).toThrow(new ConfigError(`${name} é obrigatória`));
    }
  });

  it("nunca repete o valor de um segredo na mensagem de erro", () => {
    const attempts: Array<Record<string, string>> = [
      { ...base, BROWSER_WS_ENDPOINT: `http://10.0.0.2/${WS_PATH}` },
      { ...base, SCAN_LEASE_SECONDS: "5" },
      { ...base, WORKER_ID: "bad id!" },
      { ...base, SUPABASE_URL: "ftp://x" },
    ];
    for (const env of attempts) {
      try {
        loadConfig(env);
        throw new Error("deveria falhar");
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigError);
        const message = (error as Error).message;
        expect(message).not.toContain(WS_PATH);
        expect(message).not.toContain("sb_secret_");
      }
    }
  });

  it("recusa ANTHROPIC_API_KEY na semana 1", () => {
    expect(() => loadConfig({ ...base, ANTHROPIC_API_KEY: "x" })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("só aceita concorrência 1", () => {
    expect(loadConfig({ ...base, WORKER_CONCURRENCY: "1" }).workerId).toBe("worker-1");
    expect(() => loadConfig({ ...base, WORKER_CONCURRENCY: "2" })).toThrow(/WORKER_CONCURRENCY/);
  });

  it("valida faixas: lease 10..900 e NAV_TIMEOUT menor que o teto do scan", () => {
    expect(() => loadConfig({ ...base, SCAN_LEASE_SECONDS: "9" })).toThrow(/SCAN_LEASE_SECONDS/);
    expect(() => loadConfig({ ...base, SCAN_LEASE_SECONDS: "901" })).toThrow(/SCAN_LEASE_SECONDS/);
    expect(loadConfig({ ...base, SCAN_LEASE_SECONDS: "10" }).leaseSeconds).toBe(10);
    expect(() =>
      loadConfig({ ...base, NAV_TIMEOUT_MS: "60000", SCAN_MAX_DURATION_MS: "30000" }),
    ).toThrow(/NAV_TIMEOUT_MS/);
  });

  it("http só fora de produção; DINO_ENV inválido não passa", () => {
    const semEnv: Record<string, string | undefined> = { ...base };
    delete semEnv["DINO_ENV"];
    expect(() => loadConfig(semEnv)).toThrow(/https em produção/); // o padrão é production
    expect(() => loadConfig({ ...semEnv, SUPABASE_URL: "https://x.supabase.co" })).not.toThrow();
    expect(() => loadConfig({ ...base, DINO_ENV: "bogus" })).toThrow(/DINO_ENV/);
  });

  describe("IPs de laboratório", () => {
    it("a variável existir fora de DINO_ENV=test é erro, mesmo vazia", () => {
      expect(() => loadConfig({ ...base, ORCHESTRATOR_TEST_ALLOW_IPS: "" })).toThrow(
        /só é permitida com DINO_ENV=test/,
      );
      expect(() =>
        loadConfig({
          ...base,
          DINO_ENV: "development",
          ORCHESTRATOR_TEST_ALLOW_IPS: "172.31.80.10",
        }),
      ).toThrow(/DINO_ENV=test/);
    });

    it("em test aceita IP privado de laboratório", () => {
      const config = loadConfig({
        ...base,
        DINO_ENV: "test",
        ORCHESTRATOR_TEST_ALLOW_IPS: "172.31.80.10, 172.31.80.11",
      });
      expect(config.testAllowIps).toEqual(["172.31.80.10", "172.31.80.11"]);
    });

    it.each([
      "127.0.0.1",
      "169.254.169.254",
      "0.0.0.0",
      "100.64.0.1",
      "::1",
      "224.0.0.1",
      "nao-ip",
    ])("recusa %s", (ip) => {
      expect(() =>
        loadConfig({ ...base, DINO_ENV: "test", ORCHESTRATOR_TEST_ALLOW_IPS: ip }),
      ).toThrow(ConfigError);
    });
  });
});
