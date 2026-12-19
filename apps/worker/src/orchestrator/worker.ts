import { utimes, writeFile } from "node:fs/promises";

import type { OrchestratorConfig } from "./config";
import { describeError, type Logger } from "./logger";
import type { ScanStore } from "./queue";
import { runScan, type RunDeps } from "./run-scan";

/**
 * Laço do worker: sweep → claim → run → repetir. Um scan por vez (`WORKER_CONCURRENCY=1`, plano 5.2).
 * O desligamento (SIGTERM) NÃO finaliza o scan em andamento: o lease vence e outro worker retoma.
 */

export const HEARTBEAT_FILE = "/tmp/orchestrator.alive";

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

async function touch(path: string): Promise<void> {
  const now = new Date();
  await utimes(path, now, now).catch(() => writeFile(path, "ok").catch(() => undefined));
}

export interface WorkerDeps extends RunDeps {
  config: OrchestratorConfig;
  store: ScanStore;
  log: Logger;
  /** Troca em testes. */
  heartbeatFile?: string | null;
}

export async function runWorker(deps: WorkerDeps, shutdown: AbortSignal): Promise<void> {
  const { config, store, log } = deps;
  const heartbeatFile = deps.heartbeatFile === undefined ? HEARTBEAT_FILE : deps.heartbeatFile;
  let failures = 0;
  log.info({
    event: "worker_started",
    worker_id: config.workerId,
    lease_seconds: config.leaseSeconds,
  });

  while (!shutdown.aborted) {
    if (heartbeatFile !== null) await touch(heartbeatFile);
    try {
      await store.sweep();
      const scan = await store.claim(config.workerId, config.leaseSeconds);
      failures = 0;
      if (scan === null) {
        await sleep(config.pollIntervalMs, shutdown);
        continue;
      }
      log.info({ event: "scan_claimed", scan_id: scan.id, attempt: scan.attempts });
      await runScan(scan, deps, shutdown);
    } catch (error) {
      failures += 1;
      const wait = Math.min(30_000, config.pollIntervalMs * 2 ** Math.min(failures, 6));
      log.error({ event: "worker_loop_error", failures, wait_ms: wait, ...describeError(error) });
      await sleep(wait, shutdown);
    }
  }
  log.info({ event: "worker_stopped" });
}
