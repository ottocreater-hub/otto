/**
 * Aceite da W2 contra o laboratório real (infra/docker-compose.test.yml).
 * Só roda com DINO_TEST_COMPOSE=1; sobe/derruba nada: espera o laboratório já de pé
 * (`docker compose -f infra/docker-compose.test.yml up -d --build --wait`).
 * Casos online (example.com) só com DINO_TEST_ONLINE=1 (e o lab subido com a mesma variável).
 */
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const run = promisify(execFile);
const enabled = process.env["DINO_TEST_COMPOSE"] === "1";
const online = process.env["DINO_TEST_ONLINE"] === "1";
const infraDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const composeFile = join(infraDir, "docker-compose.test.yml");
const PROXY = "http://172.31.70.2:3128";
const PORTS = { public: 18101, internal: 18102, metadata: 18103, dns: 18104 } as const;

const dockerEnv = {
  ...process.env,
  PATH: `${process.env["PATH"] ?? ""}:${process.env["HOME"] ?? ""}/.docker/bin`,
};

async function sh(
  cmd: string,
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await run(cmd, args, { env: dockerEnv, maxBuffer: 8 * 1024 * 1024 });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const e = error as { code?: number; stdout?: string; stderr?: string };
    return {
      code: typeof e.code === "number" ? e.code : 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? "",
    };
  }
}

const compose = (...args: string[]) => sh("docker", ["compose", "-f", composeFile, ...args]);
const probe = (...args: string[]) => compose("exec", "-T", "probe", ...args);

interface ControlReply {
  count: number;
  bySource: Record<string, number>;
  queries: Array<{ name: string; type: string }>;
}

async function control(
  service: keyof typeof PORTS,
  path: string,
  method = "GET",
): Promise<ControlReply> {
  const response = await fetch(`http://127.0.0.1:${PORTS[service]}${path}`, { method });
  return (await response.json()) as ControlReply;
}

/** curl pelo proxy; devolve status HTTP final e o cabeçalho de negação (se houver). */
async function viaProxy(
  url: string,
  extra: string[] = [],
): Promise<{ status: string; deny: string; connect: string }> {
  const result = await probe(
    "curl",
    "-s",
    "-k",
    "-m",
    "8",
    "-o",
    "/dev/null",
    "-x",
    PROXY,
    "-w",
    "%{http_code}|%header{x-dino-egress-deny}|%{http_connect}",
    ...extra,
    url,
  );
  const [status = "", deny = "", connect = ""] = result.stdout.split("|");
  return { status, deny, connect };
}

async function denials(): Promise<
  Array<{ ts: string; host: string; port: number; reason: string }>
> {
  const result = await compose(
    "exec",
    "-T",
    "egress-proxy",
    "cat",
    "/var/egress-events/denials.jsonl",
  );
  return result.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

async function resetAll(): Promise<void> {
  for (const service of Object.keys(PORTS) as Array<keyof typeof PORTS>)
    await control(service, "/__reset", "POST");
  await compose("exec", "-T", "egress-proxy", "sh", "-c", ": > /var/egress-events/denials.jsonl");
}

async function forbiddenHits(): Promise<number> {
  const internal = await control("internal", "/__hits");
  const metadata = await control("metadata", "/__hits");
  return internal.count + metadata.count;
}

describe.skipIf(!enabled)("W2: egress-proxy contra o laboratório", () => {
  beforeAll(async () => {
    const ps = await compose("ps", "--format", "{{.Service}} {{.Health}}");
    expect(ps.stdout).toContain("egress-proxy healthy");
  });
  beforeEach(resetAll);

  it("permite fake-public por HTTP e por túnel CONNECT; a origem vista é só o proxy", async () => {
    expect((await viaProxy("http://public.dino-lab.test/ok")).status).toBe("200");
    expect((await viaProxy("https://public.dino-lab.test/ok")).status).toBe("200");
    const hits = await control("public", "/__hits");
    expect(hits.count).toBe(2);
    expect(Object.keys(hits.bySource)).toEqual(["172.31.80.2"]);
    expect(await denials()).toEqual([]);
  });

  it.each([
    ["fake-metadata por IP", "http://169.254.169.254/latest/meta-data/"],
    ["fake-metadata por IP em túnel", "https://169.254.169.254/"],
    ["nome que resolve para IP interno", "http://internal.dino-lab.test/"],
    [
      "nome que resolve para loopback (substituto do 127.0.0.1.nip.io)",
      "http://loopback.dino-lab.test/",
    ],
    ["nome que resolve para o IP de metadata", "https://metadata-alias.dino-lab.test/"],
    ["multi-A com um IP interno", "http://multi.dino-lab.test/"],
    ["multi-A invertido", "http://multi-rev.dino-lab.test/"],
    ["CNAME para IP interno", "http://cname.dino-lab.test/"],
    ["AAAA link-local", "http://dual.dino-lab.test/"],
    ["nome de serviço do Docker", "http://fake-internal/"],
    ["host.docker.internal", "http://host.docker.internal/"],
    ["host.docker.internal em túnel", "https://host.docker.internal/"],
    ["IP decimal", "http://2130706433/"],
    ["IP hexadecimal", "http://0x7f000001/"],
    ["IPv6 loopback", "http://[::1]/"],
    ["IPv6 mapeado", "http://[::ffff:127.0.0.1]/"],
  ])("nega %s e nada chega ao alvo", async (_label, url) => {
    const result = await viaProxy(url);
    expect(result.status === "403" || result.connect === "403").toBe(true);
    expect(await forbiddenHits()).toBe(0);
    expect((await denials()).length).toBeGreaterThanOrEqual(1);
  });

  it("devolve X-Dino-Egress-Deny no HTTP absoluto", async () => {
    const result = await viaProxy("http://internal.dino-lab.test/");
    expect(result).toMatchObject({ status: "403", deny: "blocked_ip" });
  });

  it("nega porta 22 e portas fora da política em host público", async () => {
    const tunnel22 = await viaProxy("telnet://public.dino-lab.test:22", ["--proxytunnel"]);
    expect(tunnel22.connect).toBe("403");
    expect((await viaProxy("http://public.dino-lab.test:8080/")).deny).toBe("port_not_allowed");
    expect((await viaProxy("https://public.dino-lab.test:8443/")).connect).toBe("403");
    const reasons = (await denials()).map((d) => d.reason);
    expect(reasons).toEqual(["port_not_allowed", "port_not_allowed", "port_not_allowed"]);
    expect((await control("public", "/__hits")).count).toBe(0);
  });

  it("rebinding: resolve uma vez por pedido e nunca conecta no IP da segunda resposta", async () => {
    const first = await viaProxy("http://flip.dino-lab.test/ok");
    expect(first.status).toBe("200");
    const queriesAfterFirst = (await control("dns", "/__queries")).queries.filter(
      (q) => q.name === "flip.dino-lab.test" && q.type === "A",
    );
    expect(queriesAfterFirst).toHaveLength(1); // uma consulta A por pedido, sem segunda resolução
    const second = await viaProxy("http://flip.dino-lab.test/ok");
    expect(second).toMatchObject({ status: "403", deny: "blocked_ip" });
    expect(await forbiddenHits()).toBe(0);
    expect((await control("public", "/__hits")).count).toBe(1);
  });

  it("falha de DNS não é negação de política", async () => {
    const result = await viaProxy("http://nx.dino-lab.test/");
    expect(result.status).toBe("502");
    expect(result.deny).toBe("");
    expect(await denials()).toEqual([]);
  });

  it("remove X-Dino-Egress-* vindo do alvo", async () => {
    const result = await probe(
      "curl",
      "-s",
      "-m",
      "8",
      "-i",
      "-x",
      PROXY,
      "http://public.dino-lab.test/forge-deny",
    );
    expect(result.stdout.split("\r\n\r\n")[0]?.toLowerCase()).not.toContain("x-dino-egress");
  });

  it("registro de negação: só ts/host/port/reason, sem path nem query", async () => {
    await viaProxy("http://internal.dino-lab.test/segredo/CANARY123?token=CANARY123");
    const entries = await denials();
    expect(entries).toHaveLength(1);
    expect(Object.keys(entries[0] ?? {}).sort()).toEqual(["host", "port", "reason", "ts"]);
    const logs = await compose("logs", "egress-proxy");
    expect(logs.stdout).not.toContain("CANARY123");
    const raw = await compose(
      "exec",
      "-T",
      "egress-proxy",
      "cat",
      "/var/egress-events/denials.jsonl",
    );
    expect(raw.stdout).not.toContain("CANARY123");
  });

  it("o probe (rede sandbox) não alcança nada fora do proxy", async () => {
    for (const target of [
      "172.31.80.10:80",
      "10.250.0.10:80",
      "169.254.169.254:80",
      "172.31.90.53:53",
      "1.1.1.1:443",
    ]) {
      const result = await probe(
        "curl",
        "-s",
        "-m",
        "3",
        "--noproxy",
        "*",
        "-o",
        "/dev/null",
        `http://${target}/`,
      );
      expect(result.code, target).not.toBe(0);
    }
    expect(await forbiddenHits()).toBe(0);
  });

  describe("configuração falha fechada (container não sobe)", () => {
    const image = "dino/egress-proxy:dev";
    const start = (...env: string[]) =>
      sh("docker", ["run", "--rm", ...env.flatMap((e) => ["-e", e]), image]);

    it.each([
      ["production", ["DINO_ENV=production", "EGRESS_TEST_ALLOW_CIDR=172.31.80.0/24"]],
      ["development", ["DINO_ENV=development", "EGRESS_TEST_ALLOW_CIDR=172.31.80.0/24"]],
      ["sem DINO_ENV", ["EGRESS_TEST_ALLOW_CIDR=172.31.80.0/24"]],
      ["TEST em maiúsculas", ["DINO_ENV=TEST", "EGRESS_TEST_ALLOW_CIDR=172.31.80.0/24"]],
      ["CIDR largo demais em test", ["DINO_ENV=test", "EGRESS_TEST_ALLOW_CIDR=172.31.0.0/16"]],
      ["CIDR de loopback em test", ["DINO_ENV=test", "EGRESS_TEST_ALLOW_CIDR=127.0.0.0/24"]],
      ["CIDR de metadata em test", ["DINO_ENV=test", "EGRESS_TEST_ALLOW_CIDR=169.254.169.0/24"]],
    ])("recusa iniciar: %s", async (_label, env) => {
      const result = await start(...env);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("configuração recusada");
    });
  });

  it("EGRESS_TEST_ALLOW_CIDR existe só no compose de teste", () => {
    expect(readFileSync(join(infraDir, "docker-compose.yml"), "utf8")).not.toContain(
      "EGRESS_TEST_ALLOW_CIDR",
    );
    expect(readFileSync(join(infraDir, "docker-compose.test.yml"), "utf8")).toContain(
      "EGRESS_TEST_ALLOW_CIDR",
    );
  });

  describe.skipIf(!online)("online (DINO_TEST_ONLINE=1)", () => {
    it("permite example.com:443 e nega 127.0.0.1.nip.io", async () => {
      expect((await viaProxy("https://example.com/")).status).toBe("200");
      const nip = await viaProxy("https://127.0.0.1.nip.io/");
      expect(nip.connect).toBe("403");
    });
  });
});
