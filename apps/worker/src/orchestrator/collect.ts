import type { ConsoleMessage, Page, Request, Response } from "playwright-core";

import {
  EVIDENCE_LIMITS,
  type ConsoleEntryEvidence,
  type ErrorResponseEvidence,
  type FailedRequestEvidence,
  type PageErrorEvidence,
} from "@dino/shared/evidence";
import { INVALID_URL, redactText, redactUrl } from "@dino/shared";

import { failureLabel } from "./codes";
import { hasDenial, type DenialRecord } from "./denials";

/**
 * Coleta de console, erros de página e rede durante a navegação (plano 5.4).
 * Tudo sai SANITIZADO: texto por `redactText`, URL por `redactUrl`; nunca cabeçalho, cookie nem corpo.
 * Cada lista tem teto; o que passa dele só liga o flag `truncated`.
 */

/** Cabeçalho que o egress-proxy põe numa negação HTTP (D-5). Lido só como sinal booleano. */
export const DENY_HEADER = "x-dino-egress-deny";

/**
 * O egress-proxy responde 502/503/504 ele mesmo (DNS que falha, conexão recusada, timeout, limite de conexões) e, em HTTP
 * simples, o browser vê isso como se fosse a resposta do app. Esses erros do proxy saem sem corpo, sem `Content-Type` e sem
 * `Server`; um 5xx de verdade (nginx, CDN, framework) quase sempre traz ao menos um deles. É uma heurística conservadora:
 * na dúvida o resultado é `inconclusive` ("Dino não conseguiu testar"), nunca "o app falhou". O ideal é o proxy marcar
 * as próprias falhas com um cabeçalho (pendência registrada no relatório da W4).
 */
export function isProxyGenerated(
  status: number,
  headers: Readonly<Record<string, string>>,
): boolean {
  if (status !== 502 && status !== 503 && status !== 504) return false;
  if (headers[DENY_HEADER] !== undefined) return false;
  return (
    headers["content-length"] === "0" &&
    headers["content-type"] === undefined &&
    headers["server"] === undefined &&
    headers["via"] === undefined
  );
}

export interface HostPort {
  host: string;
  port: number;
}

/** Host e porta de uma URL (porta padrão por esquema). `null` se a URL não for http(s). */
export function hostPortOf(rawUrl: string): HostPort | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const port = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
    return { host: url.hostname, port };
  } catch {
    return null;
  }
}

function safeUrl(raw: string): string | null {
  if (raw === "") return null;
  const redacted = redactUrl(raw);
  return redacted === INVALID_URL ? null : redacted.slice(0, EVIDENCE_LIMITS.url);
}

type FailedInternal = Omit<FailedRequestEvidence, "blocked_by_policy"> & {
  hostPort: HostPort | null;
  deniedByProxy: boolean;
};

export interface NavigationFailure {
  hostPort: HostPort | null;
  errorText: string;
}

export interface CollectedEvidence {
  console: ConsoleEntryEvidence[];
  page_errors: PageErrorEvidence[];
  failed_requests: FailedRequestEvidence[];
  error_responses: ErrorResponseEvidence[];
  truncated: {
    console: boolean;
    page_errors: boolean;
    failed_requests: boolean;
    error_responses: boolean;
  };
  /** Subrecursos cuja negação o registro do proxy confirmou. */
  confirmedBlocked: number;
}

export class Collector {
  private t0 = Date.now();
  private readonly consoleEntries: ConsoleEntryEvidence[] = [];
  private readonly pageErrors: PageErrorEvidence[] = [];
  private readonly failed: FailedInternal[] = [];
  private readonly errorResponses: ErrorResponseEvidence[] = [];
  private readonly truncated = {
    console: false,
    page_errors: false,
    failed_requests: false,
    error_responses: false,
  };
  private readonly navFailures: NavigationFailure[] = [];
  private mainDocumentDenied: HostPort | null = null;
  private mainDocumentProxyError: number | null = null;

  constructor(
    private readonly page: Page,
    private readonly now: () => number = Date.now,
  ) {}

  /** `at_ms` conta a partir daqui. */
  markNavigationStart(): void {
    this.t0 = this.now();
  }

  private at(): number {
    return Math.max(0, Math.min(this.now() - this.t0, 86_400_000));
  }

  attach(): void {
    this.page.on("console", (msg) => this.onConsole(msg));
    this.page.on("pageerror", (error) => this.onPageError(error));
    this.page.on("requestfailed", (request) => this.onRequestFailed(request));
    this.page.on("response", (response) => this.onResponse(response));
  }

  private onConsole(msg: ConsoleMessage): void {
    const type = msg.type();
    if (type !== "error" && type !== "warning") return;
    if (this.consoleEntries.length >= EVIDENCE_LIMITS.console) {
      this.truncated.console = true;
      return;
    }
    const location = msg.location();
    this.consoleEntries.push({
      level: type,
      text: redactText(msg.text(), { maxLength: EVIDENCE_LIMITS.consoleText }),
      source_url: safeUrl(location.url),
      line:
        Number.isInteger(location.lineNumber) && location.lineNumber >= 0
          ? location.lineNumber
          : null,
      column:
        Number.isInteger(location.columnNumber) && location.columnNumber >= 0
          ? location.columnNumber
          : null,
      at_ms: this.at(),
    });
  }

  private onPageError(error: Error): void {
    if (this.pageErrors.length >= EVIDENCE_LIMITS.pageErrors) {
      this.truncated.page_errors = true;
      return;
    }
    const name = typeof error.name === "string" && error.name !== "" ? error.name : null;
    this.pageErrors.push({
      name: name === null ? null : redactText(name, { maxLength: EVIDENCE_LIMITS.pageErrorName }),
      // Sem stack: pode ter caminhos e URLs do app.
      message: redactText(String(error.message ?? ""), {
        maxLength: EVIDENCE_LIMITS.pageErrorMessage,
      }),
      at_ms: this.at(),
    });
  }

  private isMainNavigation(request: Request): boolean {
    return request.isNavigationRequest() && request.frame() === this.page.mainFrame();
  }

  private onRequestFailed(request: Request): void {
    const errorText = request.failure()?.errorText ?? "";
    const hostPort = hostPortOf(request.url());
    if (this.isMainNavigation(request)) this.navFailures.push({ hostPort, errorText });
    this.pushFailed({
      method: request.method().slice(0, 16),
      url: safeUrl(request.url()) ?? INVALID_URL,
      resource_type: request.resourceType().slice(0, 40) || null,
      failure: failureLabel(errorText),
      at_ms: this.at(),
      hostPort,
      deniedByProxy: false,
    });
  }

  private onResponse(response: Response): void {
    const request = response.request();
    const status = response.status();
    const denied = response.headers()[DENY_HEADER] !== undefined;
    const hostPort = hostPortOf(response.url());

    if (denied) {
      // Negação HTTP do proxy: não é erro do app. Só vira "bloqueado por política" se o registro confirmar.
      if (this.isMainNavigation(request)) this.mainDocumentDenied = hostPort;
      this.pushFailed({
        method: request.method().slice(0, 16),
        url: safeUrl(response.url()) ?? INVALID_URL,
        resource_type: request.resourceType().slice(0, 40) || null,
        failure: "denied_by_egress_proxy",
        at_ms: this.at(),
        hostPort,
        deniedByProxy: true,
      });
      return;
    }
    if (isProxyGenerated(status, response.headers())) {
      // Falha do próprio proxy: não é resposta do app, então não entra na lista de erros do app.
      if (this.isMainNavigation(request)) this.mainDocumentProxyError = status;
      return;
    }
    if (status < 400) return;
    // O documento principal tem tratamento próprio (veredito), mas também entra na lista de erros.
    if (this.errorResponses.length >= EVIDENCE_LIMITS.errorResponses) {
      this.truncated.error_responses = true;
      return;
    }
    this.errorResponses.push({
      method: request.method().slice(0, 16),
      url: safeUrl(response.url()) ?? INVALID_URL,
      resource_type: request.resourceType().slice(0, 40) || null,
      status: Math.min(status, 599),
      at_ms: this.at(),
    });
  }

  private pushFailed(item: FailedInternal): void {
    if (this.failed.length >= EVIDENCE_LIMITS.failedRequests) {
      this.truncated.failed_requests = true;
      return;
    }
    this.failed.push(item);
  }

  /** Falhas de navegação do frame principal, na ordem em que ocorreram. */
  get navigationFailures(): readonly NavigationFailure[] {
    return this.navFailures;
  }

  /** Status 502/503/504 gerado pelo proxy para o documento principal (não é erro do app). */
  get proxyErrorMainDocument(): number | null {
    return this.mainDocumentProxyError;
  }

  /** Host e porta do documento principal quando o proxy respondeu com a negação HTTP. */
  get deniedMainDocument(): HostPort | null {
    return this.mainDocumentDenied;
  }

  /** Monta a evidência final. `blocked_by_policy` só vale com negação registrada para o host+porta. */
  snapshot(denials: readonly DenialRecord[]): CollectedEvidence {
    let confirmedBlocked = 0;
    const failed_requests: FailedRequestEvidence[] = this.failed.map((item) => {
      const blocked =
        item.hostPort !== null &&
        (item.deniedByProxy || item.failure === "ERR_TUNNEL_CONNECTION_FAILED") &&
        hasDenial(denials, item.hostPort.host, item.hostPort.port);
      if (blocked) confirmedBlocked += 1;
      return {
        method: item.method,
        url: item.url,
        resource_type: item.resource_type,
        failure: item.failure,
        blocked_by_policy: blocked,
        at_ms: item.at_ms,
      };
    });
    return {
      console: [...this.consoleEntries],
      page_errors: [...this.pageErrors],
      failed_requests,
      error_responses: [...this.errorResponses],
      truncated: { ...this.truncated },
      confirmedBlocked,
    };
  }
}
