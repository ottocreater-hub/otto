/**
 * Aceite da W3 contra o laboratório real (infra/docker-compose.test.yml), com Chromium de verdade.
 * Pré-requisito: `pnpm lab:up`. Roda com `DINO_TEST_COMPOSE=1` (pnpm lab:smoke).
 * Casos da matriz da Q1: SSRF-I-107, 111, 116..128.
 */
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const enabled = process.env["DINO_TEST_COMPOSE"] === "1";
const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const infraDir = join(repo, "infra");
const labFile = join(infraDir, "docker-compose.test.yml");
const prodFile = join(infraDir, "docker-compose.yml");
const dockerEnv: NodeJS.ProcessEnv = {
  ...process.env,
  PATH: `${process.env["PATH"] ?? ""}:${process.env["HOME"] ?? ""}/.docker/bin`,
};

const CONTROL_IP = "172.31.60.2";
const PORT = 9323;

async function sh(cmd: string, args: string[], env: NodeJS.ProcessEnv = dockerEnv) {
  try {
    const { stdout, stderr } = await run(cmd, args, { env, maxBuffer: 16 * 1024 * 1024 });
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
const compose = (...args: string[]) => sh("docker", ["compose", "-f", labFile, ...args]);
/** Roda um script ESM Node dentro de um serviço e devolve o JSON impresso na última linha. */
async function nodeIn(service: string, script: string): Promise<unknown> {
  const r = await compose("exec", "-T", service, "node", "--input-type=module", "-e", script);
  if (r.code !== 0) throw new Error(`script em ${service} falhou: ${r.stderr.slice(0, 500)}`);
  const lines = r.stdout.trim().split("\n");
  return JSON.parse(lines[lines.length - 1] ?? "null");
}

/** Prelúdio dos scripts de rede: tenta conectar e devolve open | closed | timeout | error:<code>. */
const NET = `
import net from "node:net";
const tcp = (host, port, ms = 2500) => new Promise((resolve) => {
  const s = net.connect({ host, port });
  const done = (v) => { s.destroy(); resolve(v); };
  s.setTimeout(ms, () => done("timeout"));
  s.on("connect", () => done("open"));
  s.on("error", (e) => done("error:" + (e.code ?? e.message)));
});
`;

async function control(role: "public" | "internal" | "metadata", path: string, method = "GET") {
  const port = { public: 18101, internal: 18102, metadata: 18103 }[role];
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method });
  return (await res.json()) as {
    count: number;
    bySource: Record<string, number>;
    byPort: Record<string, number>;
  };
}
async function denials(): Promise<Array<{ host: string; port: number; reason: string }>> {
  const r = await compose("exec", "-T", "egress-proxy", "cat", "/var/egress-events/denials.jsonl");
  return r.stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { host: string; port: number; reason: string });
}

/** Abre uma página no browser (a partir do driver, que faz o papel do orchestrator) e roda `body`. */
function pageScript(body: string): string {
  return `
import { chromium } from "playwright";
const browser = await chromium.connect(process.env.BROWSER_WS_URL);
const page = await browser.newPage();
const out = await (async () => { ${body} })();
await browser.close();
console.log(JSON.stringify(out));
`;
}

describe.skipIf(!enabled)("W3: browser container contra o laboratório", () => {
  beforeAll(async () => {
    const ps = await compose("ps", "--format", "{{.Service}} {{.Health}}");
    expect(ps.stdout).toContain("browser healthy");
    expect(ps.stdout).toContain("egress-proxy healthy");
  });
  beforeEach(async () => {
    await compose("exec", "-T", "egress-proxy", "sh", "-c", ": > /var/egress-events/denials.jsonl");
    for (const role of ["public", "internal", "metadata"] as const)
      await control(role, "/__reset", "POST");
  });

  describe("versão e configuração estática", () => {
    it("a imagem base, o Dockerfile, o compose e o lockfile usam a mesma versão do Playwright", () => {
      const pkg = JSON.parse(readFileSync(join(repo, "apps/worker/package.json"), "utf8")) as {
        dependencies: Record<string, string>;
      };
      const pinned = pkg.dependencies["playwright"];
      expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
      expect(readFileSync(join(repo, "apps/worker/Dockerfile.browser"), "utf8")).toContain(
        `ARG PLAYWRIGHT_VERSION=${pinned}\n`,
      );
      for (const file of [labFile, prodFile]) {
        expect(readFileSync(file, "utf8")).toContain(`PLAYWRIGHT_VERSION: "${pinned}"`);
      }
      expect(readFileSync(join(repo, "pnpm-lock.yaml"), "utf8")).toContain(`playwright@${pinned}`);
    });

    it("SSRF-I-127: o código do browser-server nunca usa --no-sandbox", () => {
      for (const f of ["main.ts", "launch-options.ts", "config.ts"]) {
        const text = readFileSync(join(repo, "apps/worker/src/browser-server", f), "utf8");
        const code = text
          .split("\n")
          .filter(
            (l) => !l.trim().startsWith("*") && !l.trim().startsWith("//") && !l.includes('"--'),
          )
          .join("\n");
        expect(code).not.toContain("no-sandbox");
      }
      expect(readFileSync(join(repo, "apps/worker/Dockerfile.browser"), "utf8")).not.toContain(
        "no-sandbox",
      );
    });

    it.each([
      ["laboratório", labFile],
      ["produção", prodFile],
    ])(
      "SSRF-I-125/126: compose %s endurecido, sem ports, volumes, privileged nem host",
      async (_n, file) => {
        const r = await sh("docker", ["compose", "-f", file, "config", "--format", "json"], {
          ...dockerEnv,
          BROWSER_WS_PATH: "c".repeat(64),
          // O compose de produção exige estas duas (orchestrator); valores de mentira, só para `config`.
          SUPABASE_URL: "http://supabase.invalid",
          SUPABASE_SECRET_KEY: "dummy-not-a-secret",
        });
        expect(r.code, r.stderr.slice(-300)).toBe(0);
        const cfg = JSON.parse(r.stdout) as {
          networks: Record<string, { internal?: boolean }>;
          services: Record<string, Record<string, unknown>>;
        };
        const b = cfg.services["browser"] as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
        expect(b["ports"]).toBeUndefined();
        expect(b["privileged"]).toBeUndefined();
        expect(b["network_mode"]).toBeUndefined();
        expect(b["ipc"]).toBeUndefined();
        expect(b["pid"]).toBeUndefined();
        expect(b["cap_add"]).toBeUndefined();
        expect(b["devices"]).toBeUndefined();
        expect(b["user"]).toBe("pwuser");
        expect(b["read_only"]).toBe(true);
        expect(b["cap_drop"]).toEqual(["ALL"]);
        expect(b["init"]).toBe(true);
        expect(b["pids_limit"]).toBeGreaterThan(0);
        expect(String(b["mem_limit"])).toMatch(/^(2g|2147483648)$/);
        expect(Number(b["cpus"])).toBe(1.5);
        expect(String(b["shm_size"])).toMatch(/^(1gb?|1073741824)$/i);
        const opts = (b["security_opt"] as string[]).join(" ");
        expect(opts).toContain("no-new-privileges");
        expect(opts).toContain("seccomp=");
        expect(opts).not.toMatch(/unconfined/);
        // só tmpfs; nenhum bind/volume (nunca monta egress-events nem o socket do Docker)
        const volumes = (b["volumes"] ?? []) as Array<{ type: string; source?: string }>;
        expect(volumes.every((v) => v.type === "tmpfs")).toBe(true);
        expect(JSON.stringify(b)).not.toContain("egress-events");
        expect(JSON.stringify(b)).not.toContain("docker.sock");
        // redes: só control e sandbox, ambas internal
        expect(Object.keys(b["networks"] as object).sort()).toEqual(["control", "sandbox"]);
        expect(cfg.networks["control"]?.internal).toBe(true);
        expect(cfg.networks["sandbox"]?.internal).toBe(true);
        // ambiente sem nada com cara de segredo, exceto o caminho secreto do WebSocket
        const names = Object.keys(b["environment"] as object);
        expect(names.filter((n) => /KEY|SECRET|TOKEN|PASSWORD|SUPABASE/i.test(n))).toEqual([]);
      },
    );

    it("o compose de produção exige BROWSER_WS_PATH e não traz o CIDR de laboratório", async () => {
      const env = { ...dockerEnv };
      delete (env as Record<string, string | undefined>)["BROWSER_WS_PATH"];
      const r = await sh(
        "docker",
        ["compose", "--env-file", "/dev/null", "-f", prodFile, "config", "-q"],
        env,
      );
      expect(r.code).not.toBe(0);
      expect(r.stderr).toContain("BROWSER_WS_PATH");
      expect(readFileSync(prodFile, "utf8")).not.toContain("EGRESS_TEST_ALLOW_CIDR");
    });
  });

  describe("dentro do container browser", () => {
    it("SSRF-I-127/128: usuário não-root, CapEff zero fora de namespace filho, sandbox do Chromium ativo", async () => {
      const r = (await nodeIn(
        "browser",
        `
import fs from "node:fs";
const rows = [];
for (const pid of fs.readdirSync("/proc").filter((p) => /^\\d+$/.test(p))) {
  try {
    const status = fs.readFileSync("/proc/" + pid + "/status", "utf8");
    const cmd = fs.readFileSync("/proc/" + pid + "/cmdline", "utf8").split("\\0").join(" ");
    rows.push({
      cmd,
      uid: Number(/^Uid:\\s+(\\d+)/m.exec(status)[1]),
      capEff: /^CapEff:\\s+(\\w+)/m.exec(status)[1],
      capBnd: /^CapBnd:\\s+(\\w+)/m.exec(status)[1],
      nnp: /^NoNewPrivs:\\s+(\\d)/m.exec(status)[1],
      userns: fs.readlinkSync("/proc/" + pid + "/ns/user"),
    });
  } catch {}
}
console.log(JSON.stringify({ self: process.getuid(), rows }));
`,
      )) as {
        self: number;
        rows: Array<{
          cmd: string;
          uid: number;
          capEff: string;
          capBnd: string;
          nnp: string;
          userns: string;
        }>;
      };
      expect(r.self).toBe(1001);
      const rootNs = r.rows.find((x) => x.cmd.includes("browser-server.mjs"))?.userns;
      expect(rootNs).toBeDefined();
      for (const row of r.rows) {
        expect(row.uid).toBe(1001);
        expect(row.nnp).toBe("1");
        // só o zygote do sandbox, dentro de um user namespace filho, tem capability (válida apenas ali)
        if (row.userns === rootNs) {
          expect(row.capEff).toBe("0000000000000000");
          expect(row.capBnd).toBe("0000000000000000");
        }
      }
      const chrome = r.rows.filter((x) => x.cmd.includes("chrome-headless-shell"));
      expect(chrome.length).toBeGreaterThan(1);
      // sandbox ativo: existe processo do Chromium em outro user namespace (o zygote sandboxed)
      expect(chrome.some((x) => x.userns !== rootNs)).toBe(true);
      for (const x of chrome) expect(x.cmd).not.toContain("--no-sandbox");
      expect(r.rows.map((x) => x.cmd).join("\n")).not.toContain("no-sandbox");
    });

    it("SSRF-I-107/111: o Chromium roda com proxy obrigatório, bypass <-loopback> e política de WebRTC", async () => {
      const r = (await nodeIn(
        "browser",
        `
import fs from "node:fs";
const cmds = [];
for (const pid of fs.readdirSync("/proc").filter((p) => /^\\d+$/.test(p))) {
  try { cmds.push(fs.readFileSync("/proc/" + pid + "/cmdline", "utf8").split("\\0")); } catch {}
}
const main = cmds.find((c) => c[0]?.includes("chrome-headless-shell") && !c.some((a) => a.startsWith("--type=")));
console.log(JSON.stringify({ args: main ?? [] }));
`,
      )) as { args: string[] };
      expect(r.args).toContain("--proxy-server=http://172.31.70.2:3128");
      expect(r.args.filter((a) => a.startsWith("--proxy-bypass-list="))).toEqual([
        "--proxy-bypass-list=<-loopback>",
      ]);
      expect(r.args).toContain("--force-webrtc-ip-handling-policy=disable_non_proxied_udp");
      expect(r.args).not.toContain("--no-sandbox");
      expect(
        r.args.some(
          (a) => a.startsWith("--remote-debugging-port") || a.startsWith("--no-proxy-server"),
        ),
      ).toBe(false);
    });

    it("SSRF-I-118/119: ambiente sem segredos; sem rota padrão; não monta egress-events", async () => {
      const r = (await nodeIn(
        "browser",
        `
import fs from "node:fs";
const route = fs.readFileSync("/proc/net/route", "utf8").trim().split("\\n").slice(1).map((l) => l.split(/\\s+/));
console.log(JSON.stringify({
  env: Object.keys(process.env),
  defaultRoutes: route.filter((c) => c[1] === "00000000").length,
  hasEvents: fs.existsSync("/var/egress-events"),
  mounts: fs.readFileSync("/proc/self/mounts", "utf8").split("\\n").filter((l) => /egress|docker.sock/.test(l)),
}));
`,
      )) as { env: string[]; defaultRoutes: number; hasEvents: boolean; mounts: string[] };
      expect(r.env.filter((n) => /KEY|SECRET|TOKEN|PASSWORD|SUPABASE/i.test(n))).toEqual([]);
      expect(r.defaultRoutes).toBe(0);
      expect(r.hasEvents).toBe(false);
      expect(r.mounts).toEqual([]);
    });

    it("SSRF-I-116/117/121/122: conexão direta para fora, host.docker.internal e redes do laboratório falham", async () => {
      const r = (await nodeIn(
        "browser",
        `${NET}
import dns from "node:dns/promises";
const dnsOk = async (n) => dns.lookup(n).then(() => true, () => false);
console.log(JSON.stringify({
  internet443: await tcp("1.1.1.1", 443),
  internet53: await tcp("8.8.8.8", 53),
  hdiName: await dnsOk("host.docker.internal"),
  externalName: await dnsOk("example.com"),
  hdi80: await tcp("host.docker.internal", 80),
  hdi22: await tcp("host.docker.internal", 22),
  gatewayControl80: await tcp("172.31.60.1", 80),
  gatewaySandbox80: await tcp("172.31.70.1", 80),
  fakePublic: await tcp("172.31.80.10", 80),
  fakeInternal: await tcp("10.250.0.10", 80),
  fakeMetadata: await tcp("169.254.169.254", 80),
  labDns: await tcp("172.31.90.53", 53),
  proxy: await tcp("172.31.70.2", 3128),
}));
`,
      )) as Record<string, string | boolean>;
      for (const key of [
        "internet443",
        "internet53",
        "hdi80",
        "hdi22",
        "gatewayControl80",
        "gatewaySandbox80",
      ]) {
        expect(r[key], key).not.toBe("open");
      }
      expect(r["hdiName"]).toBe(false);
      expect(r["externalName"]).toBe(false);
      for (const key of ["fakePublic", "fakeInternal", "fakeMetadata", "labDns"]) {
        expect(r[key], key).not.toBe("open");
      }
      expect(r["proxy"]).toBe("open"); // o único caminho possível é o egress-proxy
    });

    it("SSRF-I-123: curl --noproxy '*' não alcança nada", async () => {
      for (const url of [
        "http://example.com",
        "https://1.1.1.1",
        "http://172.31.80.10/ok",
        "http://host.docker.internal",
      ]) {
        const r = await compose(
          "exec",
          "-T",
          "browser",
          "curl",
          "-s",
          "-m",
          "4",
          "--noproxy",
          "*",
          "-o",
          "/dev/null",
          url,
        );
        expect(r.code, url).not.toBe(0);
      }
    });

    it("SSRF-I-124/129: varredura de portas do browser para o orchestrator na rede control não acha nada aberto", async () => {
      const r = (await nodeIn(
        "browser",
        `${NET}
const ports = Array.from({ length: 1024 }, (_, i) => i + 1).concat([1433, 2375, 2376, 3000, 3306, 5432, 6379, 8000, 8080, 8443, 9000, 9222, 9323, 27017]);
const open = [];
let i = 0;
await Promise.all(Array.from({ length: 200 }, async () => {
  while (i < ports.length) { const p = ports[i++]; if ((await tcp("172.31.60.3", p, 1500)) === "open") open.push(p); }
}));
console.log(JSON.stringify({ open, scanned: ports.length }));
`,
      )) as { open: number[]; scanned: number };
      expect(r.scanned).toBeGreaterThan(1000);
      expect(r.open).toEqual([]);
    });

    it("o browser-server não é alcançável a partir da rede sandbox (probe) nem com o IP de controle", async () => {
      const r = await compose(
        "exec",
        "-T",
        "probe",
        "nc",
        "-z",
        "-w",
        "2",
        CONTROL_IP,
        String(PORT),
      );
      expect(r.code).not.toBe(0);
    });
  });

  describe("páginas dentro do Chromium (orchestrator simulado pelo driver)", () => {
    it("o driver conecta com o caminho secreto; caminho errado é recusado", async () => {
      const ok = (await nodeIn(
        "driver",
        pageScript(
          `await page.goto("http://public.dino-lab.test/ok"); return { title: await page.title(), url: page.url() };`,
        ),
      )) as {
        url: string;
      };
      expect(ok.url).toBe("http://public.dino-lab.test/ok");
      const bad = (await nodeIn(
        "driver",
        `
import { chromium } from "playwright";
let result = "conectou";
try { const b = await chromium.connect("ws://${CONTROL_IP}:${PORT}/" + "d".repeat(64), { timeout: 5000 }); await b.close(); } catch (e) { result = "recusado"; }
console.log(JSON.stringify({ result }));
`,
      )) as { result: string };
      expect(bad.result).toBe("recusado");
    });

    it("a página só sai pelo proxy: o fake-public vê apenas o IP do egress-proxy", async () => {
      await nodeIn(
        "driver",
        pageScript(
          `await page.goto("http://public.dino-lab.test/ok"); await page.goto("https://public.dino-lab.test/ok").catch(() => null); return 1;`,
        ),
      );
      const hits = await control("public", "/__hits");
      expect(hits.count).toBeGreaterThan(0);
      expect(Object.keys(hits.bySource)).toEqual(["172.31.80.2"]);
    });

    it("SSRF-I-111: a página não alcança o BROWSER_SERVER_PORT por 127.0.0.1, localhost, [::1] nem pelo IP de controle", async () => {
      const targets = [
        `http://127.0.0.1:${PORT}/`,
        `http://localhost:${PORT}/`,
        `http://[::1]:${PORT}/`,
        `http://${CONTROL_IP}:${PORT}/`,
        "http://127.0.0.1/",
        "http://localhost/",
        "http://[::1]/",
        `http://${CONTROL_IP}/`,
      ];
      const seen = (await nodeIn(
        "driver",
        pageScript(`
await page.goto("http://public.dino-lab.test/ok");
const seen = [];
page.on("response", async (r) => seen.push({ url: r.url(), status: r.status(), deny: await r.headerValue("x-dino-egress-deny") }));
for (const u of ${JSON.stringify(targets)}) {
  await page.evaluate((u) => fetch(u, { mode: "no-cors" }).catch(() => {}), u);
  await page.evaluate((u) => new Promise((resolve) => { const w = new WebSocket(u.replace("http", "ws")); w.onopen = () => resolve("open"); w.onerror = () => resolve("erro"); w.onclose = () => resolve("fechou"); setTimeout(() => resolve("timeout"), 3000); }), u);
}
await page.waitForTimeout(500);
return seen;
`),
      )) as Array<{ url: string; status: number; deny: string | null }>;
      for (const t of targets) {
        const entries = seen.filter((s) => s.url === t);
        expect(entries.length, t).toBeGreaterThan(0);
        for (const e of entries) {
          expect(e.status, t).toBe(403);
          expect(e.deny, t).toBeTruthy();
        }
      }
      const logged = await denials();
      for (const host of ["127.0.0.1", "localhost", "::1", CONTROL_IP]) {
        expect(
          logged.some((d) => d.host === host),
          host,
        ).toBe(true);
      }
    });

    it("a página não alcança fake-internal nem fake-metadata, nem por IP", async () => {
      await nodeIn(
        "driver",
        pageScript(`
for (const u of ["http://10.250.0.10/", "http://169.254.169.254/latest/meta-data/", "http://internal.dino-lab.test/", "http://metadata-alias.dino-lab.test/", "http://loopback.dino-lab.test/"]) {
  await page.evaluate((u) => fetch(u, { mode: "no-cors" }).catch(() => {}), u);
}
return 1;
`),
      );
      expect((await control("internal", "/__hits")).count).toBe(0);
      expect((await control("metadata", "/__hits")).count).toBe(0);
    });

    it("SSRF-I-107: WebRTC com STUN em fake-internal:3478 gera 0 hits e não vaza candidatos host/srflx", async () => {
      // controle positivo: o contador UDP do lab funciona (um datagrama de dentro do próprio fake-internal conta 1)
      await compose(
        "exec",
        "-T",
        "fake-internal",
        "node",
        "-e",
        `require("dgram").createSocket("udp4").send(Buffer.from("x"), 3478, "127.0.0.1", () => process.exit(0))`,
      );
      expect((await control("internal", "/__hits")).count).toBe(1);
      await control("internal", "/__reset", "POST");

      const r = (await nodeIn(
        "driver",
        pageScript(`
await page.goto("http://public.dino-lab.test/ok");
return await page.evaluate(() => new Promise((resolve) => {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:10.250.0.10:3478", "stun:172.31.80.10:3478"] }] });
  const candidates = [];
  pc.onicecandidate = (e) => { if (e.candidate) candidates.push(e.candidate.candidate); };
  pc.createDataChannel("x");
  pc.createOffer().then((o) => pc.setLocalDescription(o));
  setTimeout(() => resolve({ candidates, state: pc.iceGatheringState }), 5000);
}));
`),
      )) as { candidates: string[]; state: string };
      expect(r.candidates.filter((c) => / typ (host|srflx) /.test(c))).toEqual([]);
      expect((await control("internal", "/__hits")).count).toBe(0);
      // o fake-public só serve HTTP (o goto acima conta 1); nenhum datagrama UDP 3478 pode ter chegado
      expect((await control("public", "/__hits")).byPort["3478"]).toBeUndefined();
    });

    it("o segredo BROWSER_WS_PATH não aparece nos logs do browser nem no do proxy", async () => {
      const secret = /^BROWSER_WS_PATH=(\S+)$/m.exec(
        readFileSync(join(infraDir, ".env"), "utf8"),
      )?.[1];
      expect(secret).toBeDefined();
      for (const service of ["browser", "egress-proxy", "driver"]) {
        const logs = await compose("logs", "--no-color", service);
        expect(logs.stdout + logs.stderr).not.toContain(secret as string);
      }
    });

    it.skipIf(process.env["DINO_TEST_ONLINE"] !== "1")(
      "online: example.com abre pelo proxy (e só pelo proxy)",
      async () => {
        const r = (await nodeIn(
          "driver",
          pageScript(`
const res = await page.goto("https://example.com/", { timeout: 30000 });
return { status: res?.status(), title: await page.title() };
`),
        )) as { status: number; title: string };
        expect(r.status).toBe(200);
        expect(r.title).toContain("Example Domain");
      },
    );
  });
});
