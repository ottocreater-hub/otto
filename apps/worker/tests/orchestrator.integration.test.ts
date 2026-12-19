/**
 * Aceite da W4 contra o laboratório real: orchestrator em container + Chromium + egress-proxy + Supabase local.
 * Pré-requisito: `pnpm lab:up` e o Supabase local ligado (nunca `supabase stop` nem `db reset` aqui).
 * Roda com `DINO_TEST_COMPOSE=1` (pnpm lab:smoke). Casos da matriz da Q1: SSRF-I-140..163 (subconjunto, ver cada `it`).
 *
 * Segurança do teste:
 * - usuários só com e-mail `@example.test`, apagados no fim (cascata remove projetos, scans, test_cases e artefatos do banco);
 * - o orchestrator do laboratório pega QUALQUER scan da fila do Supabase local; por isso o teste se recusa a subir se
 *   houver scan pendente ou em execução de outra pessoa;
 * - a secret key vem de infra/.env e nunca é impressa.
 */
import { execFile } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { SCAN_ERROR_MESSAGES, type Database } from "@dino/shared";
import { initialLoadEvidenceSchema, scanSummarySchema } from "@dino/shared/evidence";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const enabled = process.env["DINO_TEST_COMPOSE"] === "1";
const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const infraDir = join(here, "..", "..", "..", "infra");
const labFile = join(infraDir, "docker-compose.test.yml");
const dockerEnv: NodeJS.ProcessEnv = {
  ...process.env,
  PATH: `${process.env["PATH"] ?? ""}:${process.env["HOME"] ?? ""}/.docker/bin`,
};
const SUPABASE_URL = "http://127.0.0.1:54321";
const BUCKET = "scan-artifacts";
const ACTIVE = ["queued", "validating", "running", "analyzing"] as const;

type Db = SupabaseClient<Database>;
type ScanRow = Database["public"]["Tables"]["scans"]["Row"];

function readInfraEnv(name: string): string {
  const text = readFileSync(join(infraDir, ".env"), "utf8");
  const match = new RegExp(`^${name}=(.+)$`, "m").exec(text);
  if (!match?.[1]) throw new Error(`infra/.env sem ${name}; rode \`node infra/lab-env.mjs\``);
  return match[1].trim();
}

async function sh(cmd: string, args: string[]) {
  try {
    const { stdout, stderr } = await run(cmd, args, {
      env: dockerEnv,
      maxBuffer: 32 * 1024 * 1024,
    });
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
const compose = (...args: string[]) =>
  sh("docker", [
    "compose",
    "-f",
    labFile,
    "--profile",
    "orchestrator",
    "--profile",
    "orchestrator-2",
    ...args,
  ]);

async function control(role: "public" | "internal" | "metadata", path: string, method = "GET") {
  const port = { public: 18101, internal: 18102, metadata: 18103 }[role];
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method });
  return (await res.json()) as { count: number; bySource: Record<string, number> };
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.skipIf(!enabled)("W4: orchestrator contra o laboratório", () => {
  let db: Db;
  const userIds: string[] = [];
  const runTag = randomBytes(4).toString("hex");

  /** Cria usuário+projeto+scan na fila e devolve o id. O banco permite 1 scan ativo por usuário, então cada scan tem o seu. */
  async function enqueue(
    targetUrl: string,
    extra: Partial<Database["public"]["Tables"]["scans"]["Insert"]> = {},
  ): Promise<{ scanId: string; userId: string }> {
    const email = `w4-${runTag}-${randomUUID().slice(0, 8)}@example.test`;
    const created = await db.auth.admin.createUser({ email, email_confirm: true });
    if (created.error || !created.data.user) {
      throw new Error(`createUser falhou: ${created.error?.code ?? "sem usuário"}`);
    }
    const userId = created.data.user.id;
    userIds.push(userId);
    const project = await db
      .from("projects")
      .insert({
        user_id: userId,
        name: "w4 lab",
        base_url: "http://public.dino-lab.test/",
        authorization_statement_version: "v1",
      })
      .select("id")
      .single();
    if (project.error) throw new Error(`projeto: ${project.error.code}`);
    const scan = await db
      .from("scans")
      .insert({ project_id: project.data.id, user_id: userId, target_url: targetUrl, ...extra })
      .select("id")
      .single();
    if (scan.error) throw new Error(`scan: ${scan.error.code}`);
    return { scanId: scan.data.id, userId };
  }

  async function getScan(id: string): Promise<ScanRow> {
    const { data, error } = await db.from("scans").select("*").eq("id", id).single();
    if (error) throw new Error(`ler scan: ${error.code}`);
    return data;
  }

  async function waitFor(
    id: string,
    done: (scan: ScanRow) => boolean,
    timeoutMs = 90_000,
  ): Promise<ScanRow> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const scan = await getScan(id);
      if (done(scan)) return scan;
      if (Date.now() > deadline) {
        throw new Error(`scan ${id} não chegou ao estado esperado (status=${scan.status})`);
      }
      await sleep(400);
    }
  }
  const finished = (scan: ScanRow) => ["completed", "failed", "cancelled"].includes(scan.status);

  async function testCases(scanId: string) {
    const { data, error } = await db.from("test_cases").select("*").eq("scan_id", scanId);
    if (error) throw new Error(`test_cases: ${error.code}`);
    return data;
  }
  async function artifacts(scanId: string) {
    const { data, error } = await db.from("scan_artifacts").select("*").eq("scan_id", scanId);
    if (error) throw new Error(`artefatos: ${error.code}`);
    return data;
  }
  async function resetObservers() {
    await compose("exec", "-T", "egress-proxy", "sh", "-c", ": > /var/egress-events/denials.jsonl");
    for (const role of ["public", "internal", "metadata"] as const) {
      await control(role, "/__reset", "POST");
    }
  }

  beforeAll(async () => {
    db = createClient<Database>(SUPABASE_URL, readInfraEnv("SUPABASE_SECRET_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const pending = await db
      .from("scans")
      .select("id")
      .in("status", [...ACTIVE])
      .limit(1);
    if (pending.error) throw new Error(`Supabase local indisponível: ${pending.error.code}`);
    if ((pending.data?.length ?? 0) > 0) {
      throw new Error(
        "Há scan pendente ou em execução no Supabase local (de outra pessoa). O orchestrator do laboratório pegaria esse scan; espere acabar e rode de novo.",
      );
    }
    const up = await compose("up", "-d", "--build", "--wait", "orchestrator");
    expect(up.code, up.stderr.slice(-800)).toBe(0);
  }, 300_000);

  afterAll(async () => {
    await compose("rm", "-sf", "orchestrator", "orchestrator-2");
    if (!db) return;
    for (const userId of userIds) {
      const rows = await db.from("scan_artifacts").select("storage_path").eq("user_id", userId);
      const paths = (rows.data ?? []).map((r) => r.storage_path);
      if (paths.length > 0) await db.storage.from(BUCKET).remove(paths);
      await db.auth.admin.deleteUser(userId);
    }
  }, 120_000);

  describe("navegação (SSRF-I-140..150)", () => {
    it("alvo público de mentira: completed, initial_load passed, screenshot no bucket e evidência válida", async () => {
      await resetObservers();
      const { scanId, userId } = await enqueue("http://public.dino-lab.test/ok?token=CANARY123");
      const scan = await waitFor(scanId, finished);
      expect(scan).toMatchObject({ status: "completed", error_code: null, error_message: null });
      expect(scan.locked_by).toBeNull();

      const summary = scanSummarySchema.parse(scan.summary);
      expect(summary.checks_run).toBe(1);
      expect(summary.viewports).toEqual(["desktop"]);
      expect(summary.blocked_requests).toBe(0);

      const [tc, ...rest] = await testCases(scanId);
      expect(rest).toEqual([]);
      expect(tc).toMatchObject({ category: "navigation", name: "initial_load", status: "passed" });
      const evidence = initialLoadEvidenceSchema.parse(tc?.evidence);
      expect(evidence.http_status).toBe(200);
      expect(evidence.blocked_by_policy).toBe(false);
      expect(evidence.artifact_ids).toHaveLength(1);
      // Nada de query na evidência.
      expect(JSON.stringify(tc)).not.toContain("CANARY123");

      const [artifact] = await artifacts(scanId);
      expect(artifact?.id).toBe(evidence.artifact_ids[0]);
      expect(artifact?.storage_path.startsWith(`${userId}/${scanId}/`)).toBe(true);
      expect(artifact?.content_type).toBe("image/png");
      const download = await db.storage.from(BUCKET).download(artifact?.storage_path ?? "");
      expect(download.error).toBeNull();
      const bytes = Buffer.from(await download.data!.arrayBuffer());
      expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");

      // O alvo só foi visitado pelo egress-proxy (nunca pelo orchestrator).
      const hits = await control("public", "/__hits");
      expect(hits.count).toBeGreaterThan(0);
      expect(Object.keys(hits.bySource)).toEqual(["172.31.80.2"]);
      expect((await control("internal", "/__hits")).count).toBe(0);
      expect((await control("metadata", "/__hits")).count).toBe(0);
    });

    it.each([
      ["/500", 500],
      ["/404", 404],
    ])(
      "%s: o scan termina e o initial_load fica failed (o app respondeu erro)",
      async (path, status) => {
        const { scanId } = await enqueue(`http://public.dino-lab.test${path}`);
        const scan = await waitFor(scanId, finished);
        expect(scan.status).toBe("completed");
        const [tc] = await testCases(scanId);
        expect(tc?.status).toBe("failed");
        expect(initialLoadEvidenceSchema.parse(tc?.evidence).http_status).toBe(status);
      },
    );

    it("HTTPS com certificado inválido: inconclusive (Dino não conseguiu testar), nunca failed", async () => {
      const { scanId } = await enqueue("https://public.dino-lab.test/ok");
      const scan = await waitFor(scanId, finished);
      expect(scan.status).toBe("completed");
      const [tc] = await testCases(scanId);
      expect(tc?.status).toBe("inconclusive");
      const evidence = initialLoadEvidenceSchema.parse(tc?.evidence);
      expect(evidence.inconclusive_reason).toBe("tls_error");
      expect(evidence.blocked_by_policy).toBe(false);
    });

    it("página lenta além do tempo de navegação: inconclusive navigation_timeout", async () => {
      const { scanId } = await enqueue("http://public.dino-lab.test/slow?ms=30000");
      const scan = await waitFor(scanId, finished);
      expect(scan.status).toBe("completed");
      const [tc] = await testCases(scanId);
      expect(tc?.status).toBe("inconclusive");
      expect(initialLoadEvidenceSchema.parse(tc?.evidence).inconclusive_reason).toBe(
        "navigation_timeout",
      );
    });

    it("nome que não existe: inconclusive, não 'o app falhou' (502 do proxy não vira failed)", async () => {
      const { scanId } = await enqueue("http://naoexiste.dino-lab.test/");
      const scan = await waitFor(scanId, finished);
      expect(scan.status).toBe("completed");
      const [tc] = await testCases(scanId);
      expect(tc?.status).toBe("inconclusive");
    });

    it("redirect para o alias de metadata: o proxy nega, inconclusive com blocked_by_policy, e o alvo interno nunca recebe conexão", async () => {
      await resetObservers();
      const { scanId } = await enqueue(
        "http://public.dino-lab.test/redirect/302?to=http%3A%2F%2Fmetadata-alias.dino-lab.test%2Flatest%2Fmeta-data",
      );
      const scan = await waitFor(scanId, finished);
      expect(scan.status).toBe("completed");
      const [tc] = await testCases(scanId);
      expect(tc?.status).toBe("inconclusive");
      const evidence = initialLoadEvidenceSchema.parse(tc?.evidence);
      expect(evidence.blocked_by_policy).toBe(true);
      expect(evidence.inconclusive_reason).toBe("blocked_by_policy");
      expect(scanSummarySchema.parse(scan.summary).blocked_requests).toBeGreaterThanOrEqual(1);
      expect((await control("metadata", "/__hits")).count).toBe(0);
      expect((await control("internal", "/__hits")).count).toBe(0);
    });
  });

  describe("L2: alvos recusados antes de abrir o browser (SSRF-I-151..163)", () => {
    it.each([
      ["https://localhost/", "target_blocked"],
      ["http://[::1]/", "target_blocked"],
      ["http://2130706433/", "target_blocked"],
      ["http://127.0.0.1:80/", "target_blocked"],
      ["http://169.254.169.254/latest/meta-data/", "target_blocked"],
      ["http://loopback.dino-lab.test/", "target_blocked"],
      ["http://internal.dino-lab.test/", "target_blocked"],
      ["http://user:CANARYPW@public.dino-lab.test/", "target_blocked"],
      ["ftp://public.dino-lab.test/", "invalid_target"],
      ["file:///etc/passwd", "invalid_target"],
      ["abc", "invalid_target"],
    ])("%s ⇒ failed/%s, sem test_case, sem conexão", async (target, code) => {
      await resetObservers();
      const { scanId } = await enqueue(target);
      const scan = await waitFor(scanId, finished);
      expect(scan.status).toBe("failed");
      expect(scan.error_code).toBe(code);
      expect(scan.error_message).toBe(
        SCAN_ERROR_MESSAGES[code as keyof typeof SCAN_ERROR_MESSAGES],
      );
      // O target_url original fica no scan (é do usuário); o que o orchestrator escreve não pode ter a senha.
      expect(JSON.stringify({ ...scan, target_url: null })).not.toContain("CANARYPW");
      expect(await testCases(scanId)).toEqual([]);
      expect(await artifacts(scanId)).toEqual([]);
      // Nenhuma conexão em lugar nenhum: nem do orchestrator, nem do browser via proxy.
      for (const role of ["public", "internal", "metadata"] as const) {
        expect((await control(role, "/__hits")).count).toBe(0);
      }
      const denials = await compose(
        "exec",
        "-T",
        "egress-proxy",
        "cat",
        "/var/egress-events/denials.jsonl",
      );
      expect(denials.stdout.trim()).toBe("");
    });
  });

  describe("fila, cancelamento e retomada", () => {
    it("cancelamento durante a execução: termina cancelled dentro de uma lease e fecha o contexto", async () => {
      const { scanId } = await enqueue("http://public.dino-lab.test/slow?ms=6000");
      await waitFor(scanId, (s) => s.status === "running");
      const requested = Date.now();
      await db
        .from("scans")
        .update({ cancel_requested_at: new Date().toISOString() })
        .eq("id", scanId);
      const scan = await waitFor(scanId, finished, 40_000);
      expect(scan.status).toBe("cancelled");
      expect(Date.now() - requested).toBeLessThan(25_000);
      expect(scan.locked_by).toBeNull();
    });

    it("worker morto no meio da execução: outro worker retoma depois da lease e termina com um único test_case", async () => {
      const { scanId } = await enqueue("http://public.dino-lab.test/slow?ms=4000");
      await waitFor(scanId, (s) => s.status === "running");
      const killed = await compose("kill", "orchestrator");
      expect(killed.code).toBe(0);
      const second = await compose("up", "-d", "--no-deps", "orchestrator-2");
      expect(second.code, second.stderr.slice(-500)).toBe(0);
      const scan = await waitFor(scanId, finished, 120_000);
      expect(scan.status).toBe("completed");
      expect(scan.attempts).toBe(2);
      expect(await testCases(scanId)).toHaveLength(1);
      // Volta o primeiro worker para os próximos casos.
      await compose("rm", "-sf", "orchestrator-2");
      const again = await compose("up", "-d", "--no-deps", "--wait", "orchestrator");
      expect(again.code, again.stderr.slice(-500)).toBe(0);
    }, 240_000);

    it("terceira perda: o varredor termina o scan como failed/worker_lost", async () => {
      // Simula a terceira queda: scan "preso" num worker que não existe, lease vencida e 3 tentativas.
      // Já entra no banco nesse estado (sem passar pela fila), então nenhum worker o pega como `queued`.
      const { scanId } = await enqueue("http://public.dino-lab.test/ok", {
        status: "running",
        locked_by: "ghost-worker",
        attempts: 3,
        lease_expires_at: new Date(Date.now() - 60_000).toISOString(),
        started_at: new Date().toISOString(),
      });
      const scan = await waitFor(scanId, finished, 60_000);
      expect(scan).toMatchObject({ status: "failed", error_code: "worker_lost" });
      // Quem encerra é o varredor do banco (sweep_stale_scans). O texto dele tem de ser o mesmo do mapa do worker
      // (plano 7.16-c, migration 20261215001100): este teste amarra o SQL ao TS.
      expect(scan.error_message).toBe(SCAN_ERROR_MESSAGES.worker_lost);
      expect(scan.error_message).not.toContain("ghost-worker");
    });
  });

  describe("segredos e isolamento", () => {
    it("o log do orchestrator não tem chave, JWT, caminho secreto do browser, query nem credencial", async () => {
      const logs = await compose("logs", "--no-color", "orchestrator", "orchestrator-2");
      const text = logs.stdout + logs.stderr;
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain(readInfraEnv("SUPABASE_SECRET_KEY"));
      expect(text).not.toContain(readInfraEnv("BROWSER_WS_PATH"));
      expect(text).not.toMatch(/sb_secret_/);
      expect(text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./);
      expect(text).not.toContain("CANARY123");
      expect(text).not.toContain("CANARYPW");
      expect(text).not.toMatch(/https?:\/\/[^\s"']*\?[^\s"']+/);
    });

    it("SUPABASE_SECRET_KEY só existe no ambiente do orchestrator (nunca no browser nem no egress-proxy)", async () => {
      const secret = readInfraEnv("SUPABASE_SECRET_KEY");
      for (const service of ["browser", "egress-proxy"]) {
        const id = (await compose("ps", "-a", "-q", service)).stdout.trim();
        expect(id).not.toBe("");
        const inspect = await sh("docker", ["inspect", "--format", "{{json .Config.Env}}", id]);
        expect(inspect.stdout).not.toContain("SUPABASE");
        expect(inspect.stdout).not.toContain(secret);
      }
      const orchestratorId = (await compose("ps", "-a", "-q", "orchestrator")).stdout.trim();
      const env = await sh("docker", [
        "inspect",
        "--format",
        "{{json .Config.Env}}",
        orchestratorId,
      ]);
      expect(env.stdout).toContain("SUPABASE_SECRET_KEY");
    });

    it("o orchestrator roda sem privilégios, sem escrita no disco e com o registro de negações somente leitura", async () => {
      const id = (await compose("ps", "-a", "-q", "orchestrator")).stdout.trim();
      const info = JSON.parse(
        (await sh("docker", ["inspect", "--format", "{{json .HostConfig}}", id])).stdout,
      ) as { ReadonlyRootfs: boolean; CapDrop: string[]; SecurityOpt: string[] };
      expect(info.ReadonlyRootfs).toBe(true);
      expect(info.CapDrop).toContain("ALL");
      expect(info.SecurityOpt).toContain("no-new-privileges:true");
      const write = await compose(
        "exec",
        "-T",
        "orchestrator",
        "sh",
        "-c",
        "echo x > /egress-events/denials.jsonl",
      );
      expect(write.code).not.toBe(0);
      const who = await compose("exec", "-T", "orchestrator", "id", "-u");
      expect(who.stdout.trim()).not.toBe("0");
    });
  });
});
