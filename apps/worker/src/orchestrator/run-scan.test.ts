import { EventEmitter } from "node:events";

import type { Browser } from "playwright-core";
import { describe, expect, it, vi } from "vitest";

import { initialLoadEvidenceSchema, scanSummarySchema } from "@dino/shared/evidence";

import { DENY_HEADER } from "./collect";
import type { OrchestratorConfig } from "./config";
import type { ScanRow } from "./db";
import { createLogger } from "./logger";
import type { ArtifactInsert, FinalPatch, ScanStore, TestCaseInsert } from "./queue";
import { runScan, type RunDeps } from "./run-scan";
import type { ArtifactStorage } from "./storage";

const USER = "11111111-1111-4111-8111-111111111111";
const SCAN = "22222222-2222-4222-8222-222222222222";

const config: OrchestratorConfig = {
  dinoEnv: "test",
  supabaseUrl: "http://x",
  supabaseSecretKey: "sb_secret_CANARYKEY0000",
  workerId: "w1",
  browserWsEndpoint: "ws://10.0.0.2:3000/CANARYPATH",
  artifactsBucket: "scan-artifacts",
  pollIntervalMs: 100,
  leaseSeconds: 30,
  maxScanDurationMs: 60_000,
  navTimeoutMs: 5_000,
  maxRequestsPerScan: 100,
  logLevel: "silent",
  denialLogPath: "/nonexistent",
  testAllowIps: [],
};

function scanRow(over: Partial<ScanRow> = {}): ScanRow {
  return {
    id: SCAN,
    user_id: USER,
    project_id: "33333333-3333-4333-8333-333333333333",
    target_url: "https://app.example.test/",
    status: "validating",
    attempts: 1,
    cancel_requested_at: null,
    config: {},
    created_at: new Date().toISOString(),
    error_code: null,
    error_message: null,
    finished_at: null,
    lease_expires_at: null,
    locale: "en",
    locked_by: "w1",
    started_at: null,
    summary: null,
    ...over,
  };
}

class FakeStore implements ScanStore {
  finalPatch: FinalPatch | null = null;
  finalizeCalls = 0;
  testCases: TestCaseInsert[] = [];
  artifacts: ArtifactInsert[] = [];
  running = 0;
  cleared = 0;
  cancelRequested = false;
  leaseAlive = true;
  async sweep() {
    return 0;
  }
  async claim() {
    return null;
  }
  async extendLease() {
    return this.leaseAlive && !this.cancelRequested;
  }
  async isCancelRequested() {
    return this.cancelRequested;
  }
  async markRunning() {
    this.running += 1;
    return true;
  }
  async finalize(_id: string, _w: string, patch: FinalPatch) {
    this.finalizeCalls += 1;
    this.finalPatch = patch;
    return true;
  }
  async insertTestCase(row: TestCaseInsert) {
    this.testCases.push(row);
  }
  async insertArtifact(row: ArtifactInsert) {
    this.artifacts.push(row);
    return "9f3c2a7e-5b1d-4c8a-8e6f-a1b2c3d4e5f6";
  }
  async clearPreviousAttempt() {
    this.cleared += 1;
    return ["old/path.png"];
  }
}

class FakeStorage implements ArtifactStorage {
  uploaded: string[] = [];
  removed: string[] = [];
  removeAllCalls: Array<{ prefix: string; paths: readonly string[] }> = [];
  failUpload = false;
  async uploadPng(path: string) {
    if (this.failUpload) throw new Error("falhou com https://x/?token=CANARY123");
    this.uploaded.push(path);
  }
  async remove(paths: readonly string[]) {
    this.removed.push(...paths);
  }
  async removeAll(prefix: string, paths: readonly string[]) {
    this.removeAllCalls.push({ prefix, paths });
  }
}

interface PageScript {
  goto?: () => Promise<unknown>;
  status?: number;
  headers?: Record<string, string>;
  url?: string;
}

function fakeBrowser(script: PageScript = {}) {
  const events = new EventEmitter();
  const closed = { context: 0, browser: 0 };
  const mainFrame = {};
  const page = {
    on: (e: string, h: (...a: unknown[]) => void) => events.on(e, h),
    mainFrame: () => mainFrame,
    goto: script.goto
      ? script.goto
      : async () => ({
          status: () => script.status ?? 200,
          headers: () => script.headers ?? {},
          url: () => script.url ?? "https://app.example.test/",
          request: () => ({ redirectedFrom: () => null }),
        }),
    waitForLoadState: async () => undefined,
    url: () => script.url ?? "https://app.example.test/",
    title: async () => "Home",
    locator: () => ({}),
    screenshot: async () => Buffer.from("PNGDATA"),
  };
  const context = {
    route: async () => undefined,
    on: () => undefined,
    newPage: async () => page,
    close: async () => {
      closed.context += 1;
    },
  };
  const browser = {
    version: () => "1.0",
    newContext: async () => context,
    close: async () => {
      closed.browser += 1;
    },
  } as unknown as Browser;
  return { browser, closed, events };
}

function setup(over: Partial<RunDeps> & { script?: PageScript; scan?: Partial<ScanRow> } = {}) {
  const store = new FakeStore();
  const storage = new FakeStorage();
  const fake = fakeBrowser(over.script);
  const connect = vi.fn(async () => fake.browser);
  const deps: RunDeps = {
    config,
    store,
    storage,
    log: createLogger("silent"),
    connectBrowser: connect,
    loadDenials: async () => ({ records: [], complete: true }),
    heartbeatMs: 20,
    ...over,
  };
  delete (deps as { script?: unknown }).script;
  delete (deps as { scan?: unknown }).scan;
  const shutdown = new AbortController();
  return { store, storage, fake, connect, deps, shutdown, scan: scanRow(over.scan) };
}

describe("runScan", () => {
  it("página 200: completa, passa, sobe a captura e grava evidência e resumo válidos", async () => {
    const t = setup();
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({
      status: "completed",
      errorCode: null,
      errorMessage: null,
    });
    expect(t.store.testCases).toHaveLength(1);
    const tc = t.store.testCases[0]!;
    expect(tc).toMatchObject({ category: "navigation", name: "initial_load", status: "passed" });
    expect(initialLoadEvidenceSchema.safeParse(tc.evidence).success).toBe(true);
    // O id do artefato (uuid de 36 caracteres) não pode ser tomado por segredo pela redação.
    expect(initialLoadEvidenceSchema.parse(tc.evidence).artifact_ids).toEqual([
      "9f3c2a7e-5b1d-4c8a-8e6f-a1b2c3d4e5f6",
    ]);
    expect(scanSummarySchema.safeParse(t.store.finalPatch?.summary).success).toBe(true);
    expect(t.storage.uploaded).toHaveLength(1);
    expect(t.storage.uploaded[0]).toMatch(new RegExp(`^${USER}/${SCAN}/[0-9a-f-]{36}\\.png$`));
    expect(t.store.artifacts[0]).toMatchObject({
      artifact_type: "screenshot",
      content_type: "image/png",
    });
    expect(t.fake.closed).toEqual({ context: 1, browser: 1 });
  });

  it("HTTP 500: o scan completa e o teste falha (a falha é do app)", async () => {
    const t = setup({ script: { status: 500 } });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch?.status).toBe("completed");
    expect(t.store.testCases[0]).toMatchObject({ status: "failed" });
  });

  it("alvo bloqueado: falha com target_blocked, sem abrir o browser nem criar teste", async () => {
    const t = setup({
      scan: { target_url: "https://localhost/" },
      validate: undefined,
    });
    const resolver = async () => {
      throw new Error("sem DNS");
    };
    t.deps.validate = async (url) => {
      const { validateTarget } = await import("./validate-target");
      return validateTarget(url, { resolver });
    };
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "failed", errorCode: "target_blocked" });
    expect(t.connect).not.toHaveBeenCalled();
    expect(t.store.testCases).toHaveLength(0);
    expect(t.store.running).toBe(0);
  });

  it("URL com senha: error_message não contém a senha", async () => {
    const t = setup({ scan: { target_url: "https://user:CANARYPW@app.example.test/" } });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch?.errorCode).toBe("target_blocked");
    expect(JSON.stringify(t.store.finalPatch)).not.toContain("CANARYPW");
    expect(t.connect).not.toHaveBeenCalled();
  });

  it("esquema inválido vira invalid_target", async () => {
    const t = setup({ scan: { target_url: "ftp://app.example.test/" } });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "failed", errorCode: "invalid_target" });
  });

  it("DNS que não resolve é inconclusivo, não falha do app nem do Dino", async () => {
    const t = setup({
      script: {
        goto: async () => {
          throw new Error(
            "page.goto: net::ERR_NAME_NOT_RESOLVED at https://app.example.test/?token=CANARY123",
          );
        },
      },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch?.status).toBe("completed");
    expect(t.store.testCases[0]).toMatchObject({ status: "inconclusive" });
    expect(JSON.stringify(t.store.testCases[0])).not.toContain("CANARY123");
    expect(t.storage.uploaded).toHaveLength(0);
  });

  it("negação HTTP do proxy confirmada no registro: inconclusivo com blocked_by_policy", async () => {
    const t = setup({
      script: {
        status: 403,
        headers: { [DENY_HEADER]: "blocked_ip" },
        url: "http://metadata.dino-lab.test/",
      },
      loadDenials: async () => ({
        records: [
          { ts: Date.now(), host: "metadata.dino-lab.test", port: 80, reason: "blocked_ip" },
        ],
        complete: true,
      }),
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    const tc = t.store.testCases[0]!;
    expect(tc.status).toBe("inconclusive");
    expect((tc.evidence as { blocked_by_policy: boolean }).blocked_by_policy).toBe(true);
    expect((t.store.finalPatch?.summary as { blocked_requests: number }).blocked_requests).toBe(1);
    expect(t.storage.uploaded).toHaveLength(0);
  });

  it("negação HTTP do proxy SEM linha e com registro incompleto: inconclusivo, nunca blocked_by_policy", async () => {
    const t = setup({
      script: {
        status: 403,
        headers: { [DENY_HEADER]: "blocked_ip" },
        url: "http://metadata.dino-lab.test/",
      },
      loadDenials: async () => ({ records: [], complete: false }),
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    const tc = t.store.testCases[0]!;
    expect(tc.status).toBe("inconclusive");
    const evidence = tc.evidence as { blocked_by_policy: boolean; inconclusive_reason: string };
    expect(evidence.blocked_by_policy).toBe(false);
    expect(evidence.inconclusive_reason).toBe("denial_log_incomplete");
    expect((t.store.finalPatch?.summary as { blocked_requests: number }).blocked_requests).toBe(0);
    expect(t.store.finalPatch?.status).toBe("completed");
  });

  it("502 gerado pelo proxy (sem corpo, tipo nem Server): inconclusivo, não 'o app falhou'", async () => {
    const t = setup({
      script: { status: 502, headers: { "content-length": "0" }, url: "http://app.example.test/" },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    const tc = t.store.testCases[0]!;
    expect(tc.status).toBe("inconclusive");
    const evidence = tc.evidence as { http_status: number | null; error_responses: unknown[] };
    expect(evidence.http_status).toBeNull();
    expect(evidence.error_responses).toEqual([]);
    expect(t.storage.uploaded).toHaveLength(0);
  });

  it("502 de verdade do app (com Content-Type): continua 'failed'", async () => {
    const t = setup({
      script: {
        status: 502,
        headers: { "content-length": "12", "content-type": "text/html" },
        url: "http://app.example.test/",
      },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.testCases[0]!.status).toBe("failed");
  });

  it("browser inacessível: falha do Dino com internal_error e texto estável", async () => {
    const t = setup();
    t.deps.connectBrowser = async () => {
      throw new Error("connect ws://10.0.0.2:3000/CANARYPATH recusado");
    };
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "failed", errorCode: "internal_error" });
    expect(JSON.stringify(t.store.finalPatch)).not.toContain("CANARYPATH");
  });

  it("falha no upload da captura: internal_error, sem test_case", async () => {
    const t = setup();
    t.storage.failUpload = true;
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "failed", errorCode: "internal_error" });
    expect(JSON.stringify(t.store.finalPatch)).not.toContain("CANARY123");
    expect(t.store.testCases).toHaveLength(0);
    expect(t.fake.closed.context).toBe(1);
  });

  it("segunda tentativa: apaga o que a anterior deixou antes de navegar", async () => {
    const t = setup({ scan: { attempts: 2 } });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.cleared).toBe(1);
    expect(t.storage.removeAllCalls).toEqual([
      { prefix: `${USER}/${SCAN}`, paths: ["old/path.png"] },
    ]);
  });

  it("cancelamento durante a navegação: contexto fechado e status cancelled", async () => {
    // Dispara durante a navegação (não por tempo fixo): estável em máquina lenta de CI.
    const t = setup({
      script: {
        goto: () => {
          t.store.cancelRequested = true;
          return new Promise(() => undefined);
        },
      },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "cancelled", errorCode: null });
    expect(t.fake.closed).toEqual({ context: 1, browser: 1 });
    expect(t.store.testCases).toHaveLength(0);
  });

  it("lease perdido: para, fecha o browser e NÃO finaliza (outro worker é o dono)", async () => {
    const t = setup({
      script: {
        goto: () => {
          t.store.leaseAlive = false;
          return new Promise(() => undefined);
        },
      },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalizeCalls).toBe(0);
    expect(t.fake.closed.context).toBe(1);
  });

  it("desligamento (SIGTERM): não finaliza; o lease vence e outro worker retoma", async () => {
    const t = setup({
      script: {
        goto: () => {
          setTimeout(() => t.shutdown.abort("shutdown"), 0);
          return new Promise(() => undefined);
        },
      },
    });
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalizeCalls).toBe(0);
    expect(t.fake.closed.context).toBe(1);
  });

  it("teto global do scan: falha com timeout (falha do Dino)", async () => {
    const t = setup({ script: { goto: () => new Promise(() => undefined) } });
    t.deps.config = { ...config, maxScanDurationMs: 50 };
    await runScan(t.scan, t.deps, t.shutdown.signal);
    expect(t.store.finalPatch).toMatchObject({ status: "failed", errorCode: "timeout" });
  });
});
