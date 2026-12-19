import { randomUUID } from "node:crypto";

import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
  type Response,
} from "playwright-core";

import {
  EVIDENCE_LIMITS,
  INITIAL_LOAD_TEST,
  SKIPPED_CHECKS_WEEK_1,
  SKIPPED_REASON_NOT_AVAILABLE,
  initialLoadEvidenceSchema,
  type InitialLoadEvidence,
  type RedirectHopEvidence,
} from "@dino/shared/evidence";
import {
  INVALID_URL,
  redactEvidence,
  redactText,
  redactUrl,
  SCAN_ERROR_MESSAGES,
  type Json,
  type ScanErrorCode,
} from "@dino/shared";

import { Collector, DENY_HEADER, hostPortOf, isProxyGenerated } from "./collect";
import type { OrchestratorConfig } from "./config";
import type { ScanRow } from "./db";
import { readDenialLog, type DenialLog } from "./denials";
import { describeError, hostForLog, type Logger } from "./logger";
import { classifyInitialLoad, INITIAL_LOAD_EXPECTED, type NavigationObservation } from "./outcome";
import type { FinalPatch, ScanStore } from "./queue";
import type { ArtifactStorage } from "./storage";
import { validateTarget, type ValidationResult } from "./validate-target";

/**
 * Execução de UM scan (plano 5.4): revalida o alvo (L2), conecta ao browser isolado, navega, coleta, grava e finaliza.
 * O orchestrator NUNCA acessa o alvo por conta própria: quem navega é o Chromium, saindo pelo egress-proxy.
 */

export interface RunDeps {
  config: OrchestratorConfig;
  store: ScanStore;
  storage: ArtifactStorage;
  log: Logger;
  /** Troca em testes. Em produção conecta ao browser-server por WebSocket. */
  connectBrowser?: (endpoint: string, timeoutMs: number) => Promise<Browser>;
  validate?: (targetUrl: string) => Promise<ValidationResult>;
  loadDenials?: (sinceMs: number) => Promise<DenialLog>;
  /** Só testes: intervalo do heartbeat. Padrão: um terço do lease. */
  heartbeatMs?: number;
}

export type AbortReason = "cancelled" | "lease_lost" | "shutdown" | "deadline";

/** Falha do Dino (não do alvo). Vira `failed` com código estável. */
class DinoFault extends Error {
  constructor(readonly code: "internal_error" | "timeout") {
    super(code);
    this.name = "DinoFault";
  }
}

class ScanAborted extends Error {
  constructor(readonly reason: AbortReason) {
    super(reason);
    this.name = "ScanAborted";
  }
}

export const VIEWPORT = { width: 1440, height: 900 } as const;
const BOT_TOKEN = "DinoBot/0.1";
const NETWORK_IDLE_WAIT_MS = 5_000;
const SCREENSHOT_TIMEOUT_MS = 10_000;
const MAX_SCREENSHOT_BYTES = 9_500_000;
const CONNECT_TIMEOUT_MS = 15_000;
const ALLOWED_PORTS = new Set([80, 443]);
/** Campos que podem conter dados do usuário: ficam cobertos na captura de tela (plano 5.5). */
const MASK_SELECTOR =
  'input[type="password"], input[type="email"], input[type="tel"], [autocomplete^="cc-"]';

type FinalDecision =
  { kind: "final"; patch: FinalPatch } | { kind: "abandon"; why: "lease_lost" | "shutdown" };

function failedPatch(code: ScanErrorCode): FinalPatch {
  return {
    status: "failed",
    errorCode: code,
    errorMessage: SCAN_ERROR_MESSAGES[code],
    summary: null,
  };
}

/** Rejeita quando o scan é abortado. A operação em andamento é encerrada fechando o contexto do browser. */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(new ScanAborted(abortReasonOf(signal)));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new ScanAborted(abortReasonOf(signal)));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function abortReasonOf(signal: AbortSignal): AbortReason {
  const reason: unknown = signal.reason;
  return reason === "cancelled" || reason === "lease_lost" || reason === "deadline"
    ? reason
    : "shutdown";
}

function isTimeoutError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = (error as { name?: unknown }).name;
  const message = (error as { message?: unknown }).message;
  return (
    name === "TimeoutError" ||
    (typeof message === "string" && /Timeout \d+ms exceeded/.test(message))
  );
}

function isCrash(error: unknown): boolean {
  const message =
    typeof error === "object" && error !== null ? (error as { message?: unknown }).message : null;
  return typeof message === "string" &&
    /crashed|Target (page, context or browser )?has been closed/i.test(message)
    ? /crashed/i.test(message)
    : false;
}

function redactedPublicUrl(raw: string): string | null {
  const value = redactUrl(raw);
  return value === INVALID_URL ? null : value.slice(0, EVIDENCE_LIMITS.url);
}

async function redirectChainOf(response: Response): Promise<RedirectHopEvidence[]> {
  const hops: RedirectHopEvidence[] = [];
  let request = response.request().redirectedFrom();
  while (request !== null && hops.length < EVIDENCE_LIMITS.redirectChain) {
    const answer = await request.response().catch(() => null);
    const url = redactedPublicUrl(request.url());
    const status = answer?.status();
    if (url !== null && status !== undefined && status >= 300 && status <= 399) {
      hops.unshift({ status, url });
    }
    request = request.redirectedFrom();
  }
  return hops;
}

/**
 * Roda um scan já "claimed" por este worker. Sempre termina: finaliza o scan, ou o abandona
 * (lease perdido / desligamento) para outro worker retomar depois do vencimento do lease.
 */
export async function runScan(scan: ScanRow, deps: RunDeps, shutdown: AbortSignal): Promise<void> {
  const { config, store, log } = deps;
  const scanLog = log.child({ scan_id: scan.id, attempt: scan.attempts });
  const startedAt = Date.now();

  const control = new AbortController();
  const abort = (reason: AbortReason) => {
    if (!control.signal.aborted) control.abort(reason);
  };
  const onShutdown = () => abort("shutdown");
  if (shutdown.aborted) onShutdown();
  else shutdown.addEventListener("abort", onShutdown, { once: true });

  const deadline = setTimeout(() => abort("deadline"), config.maxScanDurationMs);
  const heartbeatMs =
    deps.heartbeatMs ?? Math.max(1_000, Math.floor((config.leaseSeconds * 1000) / 3));
  let beating = false;
  const heartbeat = setInterval(() => {
    if (beating || control.signal.aborted) return;
    beating = true;
    void (async () => {
      try {
        const alive = await store.extendLease(scan.id, config.workerId, config.leaseSeconds);
        if (alive) return;
        // `false` = lock perdido OU cancelamento pedido. Só a leitura do banco distingue.
        const cancelled = await store.isCancelRequested(scan.id).catch(() => false);
        abort(cancelled ? "cancelled" : "lease_lost");
      } catch (error) {
        // Falha transitória: tenta de novo no próximo ciclo. Se o lease vencer, outro worker assume.
        scanLog.warn({ event: "heartbeat_failed", ...describeError(error) });
      } finally {
        beating = false;
      }
    })();
  }, heartbeatMs);

  let decision: FinalDecision;
  try {
    decision = await execute(scan, deps, control.signal, scanLog, startedAt);
  } catch (error) {
    decision = decideFromError(error, control.signal, scanLog);
  } finally {
    clearTimeout(deadline);
    clearInterval(heartbeat);
    shutdown.removeEventListener("abort", onShutdown);
  }

  if (decision.kind === "abandon") {
    scanLog.warn({ event: "scan_abandoned", why: decision.why });
    return;
  }
  try {
    const owned = await store.finalize(scan.id, config.workerId, decision.patch);
    if (!owned) scanLog.warn({ event: "finalize_skipped_lock_lost" });
    else
      scanLog.info({
        event: "scan_finished",
        status: decision.patch.status,
        error_code: decision.patch.errorCode,
        duration_ms: Date.now() - startedAt,
      });
  } catch (error) {
    // Sem finalizar, o lease vence e o sweep/claim decide (tentativas, worker_lost).
    scanLog.error({ event: "finalize_failed", ...describeError(error) });
  }
}

function decideFromError(error: unknown, signal: AbortSignal, log: Logger): FinalDecision {
  if (error instanceof ScanAborted) return decisionForAbort(error.reason);
  if (signal.aborted) return decisionForAbort(abortReasonOf(signal));
  if (error instanceof DinoFault) return { kind: "final", patch: failedPatch(error.code) };
  log.error({ event: "scan_internal_error", ...describeError(error) });
  return { kind: "final", patch: failedPatch("internal_error") };
}

function decisionForAbort(reason: AbortReason): FinalDecision {
  switch (reason) {
    case "cancelled":
      return {
        kind: "final",
        patch: { status: "cancelled", errorCode: null, errorMessage: null, summary: null },
      };
    case "deadline":
      return { kind: "final", patch: failedPatch("timeout") };
    case "lease_lost":
      return { kind: "abandon", why: "lease_lost" };
    case "shutdown":
      return { kind: "abandon", why: "shutdown" };
  }
}

/** Fecha sem travar: um browser emperrado não pode segurar o worker além de 5 s. */
async function closeQuietly(close: () => Promise<void> | undefined): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      Promise.resolve(close()).catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 5_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function execute(
  scan: ScanRow,
  deps: RunDeps,
  signal: AbortSignal,
  log: Logger,
  startedAt: number,
): Promise<FinalDecision> {
  const { config, store, storage } = deps;

  // Repetição depois de lease vencido: apaga o que a tentativa anterior deixou.
  if (scan.attempts > 1) {
    const paths = await raceAbort(store.clearPreviousAttempt(scan.id), signal);
    await raceAbort(storage.removeAll(`${scan.user_id}/${scan.id}`, paths), signal);
  }

  // L2: revalida URL e DNS antes de qualquer navegação.
  const validate =
    deps.validate ?? ((url: string) => validateTarget(url, { testAllowIps: config.testAllowIps }));
  const validation = await raceAbort(validate(scan.target_url), signal);
  if (!validation.ok) {
    log.warn({ event: "target_rejected", code: validation.code, reason: validation.reason });
    return { kind: "final", patch: failedPatch(validation.code) };
  }
  const target = validation.target;

  if (!(await raceAbort(store.markRunning(scan.id, config.workerId), signal))) {
    return { kind: "abandon", why: "lease_lost" };
  }
  log.info({ event: "scan_started", host: hostForLog(target.href) });

  const connect =
    deps.connectBrowser ??
    ((endpoint: string, timeout: number) => chromium.connect(endpoint, { timeout }));
  let browser: Browser;
  try {
    browser = await raceAbort(connect(config.browserWsEndpoint, CONNECT_TIMEOUT_MS), signal);
  } catch (error) {
    if (error instanceof ScanAborted) throw error;
    log.error({ event: "browser_connect_failed", ...describeError(error) });
    throw new DinoFault("internal_error");
  }

  let context: BrowserContext | undefined;
  try {
    context = await raceAbort(
      browser.newContext({
        acceptDownloads: false,
        serviceWorkers: "block",
        ignoreHTTPSErrors: false,
        permissions: [],
        viewport: VIEWPORT,
        locale: "en-US",
        userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/${browser.version()} Safari/537.36 ${BOT_TOKEN}`,
      }),
      signal,
    );
    const page = await raceAbort(context.newPage(), signal);
    return await runNavigation(scan, deps, signal, log, startedAt, target, context, page);
  } finally {
    // Fecha o contexto (e desconecta) em qualquer saída: sucesso, falha, cancelamento ou desligamento.
    await closeQuietly(() => context?.close());
    await closeQuietly(() => browser.close());
  }
}

async function runNavigation(
  scan: ScanRow,
  deps: RunDeps,
  signal: AbortSignal,
  log: Logger,
  startedAt: number,
  target: { href: string; host: string; port: number },
  context: BrowserContext,
  page: Page,
): Promise<FinalDecision> {
  const { config, store, storage } = deps;
  const loadDenials =
    deps.loadDenials ?? ((since: number) => readDenialLog(config.denialLogPath, since));

  // Proteções da página: só portas 80/443, teto de requisições, sem pop-ups nem diálogos.
  let requestCount = 0;
  let requestLimitHit = false;
  await context.route("**/*", async (route) => {
    const port = hostPortOf(route.request().url())?.port;
    requestCount += 1;
    if (requestCount > config.maxRequestsPerScan) {
      requestLimitHit = true;
      await route.abort("blockedbyclient").catch(() => undefined);
      return;
    }
    if (port !== undefined && !ALLOWED_PORTS.has(port)) {
      await route.abort("blockedbyclient").catch(() => undefined);
      return;
    }
    await route.continue().catch(() => undefined);
  });
  page.on("dialog", (dialog) => void dialog.dismiss().catch(() => undefined));
  context.on("page", (popup) => {
    if (popup !== page) void popup.close().catch(() => undefined);
  });

  let crashed = false;
  page.on("crash", () => {
    crashed = true;
  });

  const collector = new Collector(page);
  collector.attach();

  const navStartMs = Date.now();
  let domContentLoadedMs: number | null = null;
  let loadMs: number | null = null;
  page.on("domcontentloaded", () => {
    domContentLoadedMs ??= Date.now() - navStartMs;
  });
  page.on("load", () => {
    loadMs ??= Date.now() - navStartMs;
  });
  collector.markNavigationStart();

  let response: Response | null = null;
  let navError: unknown = null;
  try {
    response = await raceAbort(
      page.goto(target.href, { waitUntil: "load", timeout: config.navTimeoutMs }),
      signal,
    );
  } catch (error) {
    if (error instanceof ScanAborted) throw error;
    navError = error;
  }

  const deniedMain = response !== null && response.headers()[DENY_HEADER] !== undefined;
  const proxyErrorMain =
    response !== null && isProxyGenerated(response.status(), response.headers());
  if (response !== null && !deniedMain && !proxyErrorMain) {
    // Espera tolerante: apps que nunca ficam ociosas (polling, websockets) não atrapalham.
    await raceAbort(
      page
        .waitForLoadState("networkidle", { timeout: NETWORK_IDLE_WAIT_MS })
        .catch(() => undefined),
      signal,
    );
  }

  // Dados da página, só se houve resposta.
  let finalUrl: string | null = null;
  let pageTitle: string | null = null;
  let redirectChain: RedirectHopEvidence[] = [];
  if (response !== null) {
    finalUrl = redactedPublicUrl(page.url());
    pageTitle = await raceAbort(
      page.title().catch(() => ""),
      signal,
    ).then((title) =>
      title === "" ? null : redactText(title, { maxLength: EVIDENCE_LIMITS.pageTitle }),
    );
    redirectChain = await raceAbort(redirectChainOf(response), signal);
  }

  const denials = await raceAbort(loadDenials(navStartMs), signal).catch((error: unknown) => {
    if (error instanceof ScanAborted) throw error;
    return { records: [], complete: false } as DenialLog; // sem registro legível: nada de `blocked_by_policy`
  });

  const lastFailure = collector.navigationFailures.at(-1) ?? null;
  const observation: NavigationObservation = requestLimitHit
    ? { kind: "request_limit" }
    : response !== null
      ? {
          kind: "response",
          status: response.status(),
          deniedByProxy: deniedMain,
          proxyError: proxyErrorMain,
          hostPort: hostPortOf(response.url()),
          redirects: redirectChain.length,
        }
      : {
          kind: "error",
          errorText: lastFailure?.errorText ?? "",
          timedOut: isTimeoutError(navError),
          crashed: crashed || isCrash(navError),
          failedHostPort: lastFailure?.hostPort ?? null,
        };
  const outcome = classifyInitialLoad(observation, denials.records, denials.complete);
  if (navError !== null) {
    log.info({
      event: "navigation_failed",
      reason: outcome.inconclusiveReason,
      ...describeError(navError),
    });
  }

  // Captura de tela: só de uma página real. Falhar aqui não derruba o scan.
  const artifactIds: string[] = [];
  if (response !== null && !deniedMain && !proxyErrorMain && !crashed) {
    let png: Buffer | null = null;
    try {
      png = await raceAbort(
        page.screenshot({
          type: "png",
          fullPage: false,
          animations: "disabled",
          caret: "hide",
          mask: [page.locator(MASK_SELECTOR)],
          maskColor: "#6b7280",
          timeout: SCREENSHOT_TIMEOUT_MS,
        }),
        signal,
      );
    } catch (error) {
      if (error instanceof ScanAborted) throw error;
      log.warn({ event: "screenshot_failed", ...describeError(error) });
    }
    if (png !== null && png.byteLength <= MAX_SCREENSHOT_BYTES) {
      const path = `${scan.user_id}/${scan.id}/${randomUUID()}.png`;
      try {
        await raceAbort(storage.uploadPng(path, png), signal);
        const id = await raceAbort(
          store.insertArtifact({
            scan_id: scan.id,
            user_id: scan.user_id,
            artifact_type: "screenshot",
            storage_path: path,
            content_type: "image/png",
            size_bytes: png.byteLength,
            metadata: { viewport: "desktop", width: VIEWPORT.width, height: VIEWPORT.height },
          }),
          signal,
        );
        artifactIds.push(id);
      } catch (error) {
        if (error instanceof ScanAborted) throw error;
        // Falha ao gravar é do Dino. Remove o objeto órfão (se existir) e falha o scan.
        await storage.remove([path]).catch(() => undefined);
        log.error({ event: "artifact_failed", ...describeError(error) });
        throw new DinoFault("internal_error");
      }
    } else if (png !== null) {
      log.warn({ event: "screenshot_too_large", bytes: png.byteLength });
    }
  }

  // Monta e valida a evidência. Falhar a validação é bug do Dino, não do alvo.
  const collected = collector.snapshot(denials.records);
  const evidenceRaw: InitialLoadEvidence = {
    final_url: finalUrl,
    http_status: response !== null && !deniedMain && !proxyErrorMain ? response.status() : null,
    redirect_chain: redirectChain,
    timing_ms: { domcontentloaded: domContentLoadedMs, load: loadMs },
    page_title: pageTitle,
    console: collected.console,
    page_errors: collected.page_errors,
    failed_requests: collected.failed_requests,
    error_responses: collected.error_responses,
    truncated: collected.truncated,
    artifact_ids: artifactIds,
    blocked_by_policy: outcome.blockedByPolicy,
    inconclusive_reason: outcome.inconclusiveReason,
  };
  // Os ids dos artefatos vêm do banco (uuid de 36 caracteres) e a redação de "token longo" os confundiria com segredo:
  // redige tudo, menos eles.
  const parsed = initialLoadEvidenceSchema.safeParse({
    ...redactEvidence({ ...evidenceRaw, artifact_ids: [] }),
    artifact_ids: artifactIds,
  });
  if (!parsed.success) {
    log.error({
      event: "evidence_invalid",
      issues: parsed.error.issues.slice(0, 5).map((issue) => ({
        path: issue.path.join("."),
        code: issue.code,
      })),
    });
    throw new DinoFault("internal_error");
  }

  await raceAbort(
    store.insertTestCase({
      scan_id: scan.id,
      user_id: scan.user_id,
      category: INITIAL_LOAD_TEST.category,
      name: INITIAL_LOAD_TEST.name,
      status: outcome.status,
      expected: INITIAL_LOAD_EXPECTED,
      observed: outcome.observed,
      evidence: parsed.data as unknown as NonNullable<Json>,
    }),
    signal,
  );

  const summary = {
    checks_run: 1,
    checks_skipped: SKIPPED_CHECKS_WEEK_1.map((check) => ({
      check,
      reason: SKIPPED_REASON_NOT_AVAILABLE,
    })),
    viewports: ["desktop"],
    duration_ms: Date.now() - startedAt,
    blocked_requests: collected.confirmedBlocked + (outcome.blockedByPolicy ? 1 : 0),
  };
  log.info({
    event: "initial_load_done",
    status: outcome.status,
    reason: outcome.inconclusiveReason,
    http_status: parsed.data.http_status,
    console: parsed.data.console.length,
    failed_requests: parsed.data.failed_requests.length,
  });
  return {
    kind: "final",
    patch: { status: "completed", errorCode: null, errorMessage: null, summary },
  };
}
