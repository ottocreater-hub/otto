import {
  INCONCLUSIVE_OBSERVED,
  netErrorCode,
  reasonFromNetError,
  type InconclusiveReason,
} from "./codes";
import { hasDenial, type DenialRecord } from "./denials";
import type { HostPort } from "./collect";

/**
 * Veredito do teste `navigation/initial_load` (plano 5.4). Função pura: recebe o que a navegação mostrou e o que o
 * registro do proxy confirma. "Dino não conseguiu testar" (`inconclusive`) nunca é "o app falhou" (`failed`).
 */

export const INITIAL_LOAD_EXPECTED =
  "The page loads and the server answers with a success or redirect status.";

export type NavigationObservation =
  | {
      kind: "response";
      status: number;
      /** O proxy respondeu a negação HTTP (cabeçalho de D-5) em vez do app. */
      deniedByProxy: boolean;
      /** O próprio proxy respondeu 502/503/504 (falha de DNS, conexão ou tempo): o app não chegou a responder. */
      proxyError?: boolean;
      /** Host e porta da resposta do documento principal. */
      hostPort: HostPort | null;
      redirects: number;
    }
  | {
      kind: "error";
      errorText: string;
      timedOut: boolean;
      crashed: boolean;
      /** Host e porta da última navegação que falhou, vista pelo coletor. */
      failedHostPort: HostPort | null;
    }
  | { kind: "request_limit" };

export interface InitialLoadOutcome {
  status: "passed" | "failed" | "inconclusive";
  inconclusiveReason: InconclusiveReason | null;
  /** Só `true` com negação registrada pelo proxy para o host+porta do salto que falhou. */
  blockedByPolicy: boolean;
  observed: string;
}

function inconclusive(reason: InconclusiveReason, blocked = false): InitialLoadOutcome {
  return {
    status: "inconclusive",
    inconclusiveReason: reason,
    blockedByPolicy: blocked,
    observed: INCONCLUSIVE_OBSERVED[reason],
  };
}

export function classifyInitialLoad(
  observation: NavigationObservation,
  denials: readonly DenialRecord[],
  /** `false` quando o registro de negações pode ter perdido linhas (rotação): falta de linha não prova nada. */
  logComplete = true,
): InitialLoadOutcome {
  if (observation.kind === "request_limit") return inconclusive("request_limit");

  if (observation.kind === "response") {
    if (observation.deniedByProxy) {
      const confirmed =
        observation.hostPort !== null &&
        hasDenial(denials, observation.hostPort.host, observation.hostPort.port);
      if (confirmed) return inconclusive("blocked_by_policy", true);
      return inconclusive(logComplete ? "navigation_failed" : "denial_log_incomplete");
    }
    if (observation.proxyError === true) {
      return inconclusive(observation.status === 504 ? "connection_timeout" : "navigation_failed");
    }
    const redirects =
      observation.redirects > 0
        ? ` after ${observation.redirects} redirect${observation.redirects === 1 ? "" : "s"}`
        : "";
    if (observation.status >= 400) {
      return {
        status: "failed",
        inconclusiveReason: null,
        blockedByPolicy: false,
        observed: `The server answered with HTTP ${observation.status}${redirects}.`,
      };
    }
    return {
      status: "passed",
      inconclusiveReason: null,
      blockedByPolicy: false,
      observed: `The page loaded with HTTP ${observation.status}${redirects}.`,
    };
  }

  if (observation.crashed) return inconclusive("page_crashed");
  if (observation.timedOut) return inconclusive("navigation_timeout");
  const code = netErrorCode(observation.errorText);
  if (code === "ERR_TUNNEL_CONNECTION_FAILED") {
    const confirmed =
      observation.failedHostPort !== null &&
      hasDenial(denials, observation.failedHostPort.host, observation.failedHostPort.port);
    if (confirmed) return inconclusive("blocked_by_policy", true);
    return inconclusive(logComplete ? "tunnel_failed" : "denial_log_incomplete");
  }
  return inconclusive(reasonFromNetError(code));
}
