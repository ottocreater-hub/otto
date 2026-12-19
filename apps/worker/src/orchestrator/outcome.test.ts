import { describe, expect, it } from "vitest";

import { INCONCLUSIVE_OBSERVED, netErrorCode, reasonFromNetError, failureLabel } from "./codes";
import type { DenialRecord } from "./denials";
import { classifyInitialLoad, type NavigationObservation } from "./outcome";

const denial = (host: string, port: number): DenialRecord => ({
  ts: Date.now(),
  host,
  port,
  reason: "blocked_ip",
});
const error = (errorText: string, extra: Partial<NavigationObservation & { kind: "error" }> = {}) =>
  ({
    kind: "error",
    errorText,
    timedOut: false,
    crashed: false,
    failedHostPort: null,
    ...extra,
  }) as NavigationObservation;
const response = (status: number, extra: Record<string, unknown> = {}) =>
  ({
    kind: "response",
    status,
    deniedByProxy: false,
    hostPort: null,
    redirects: 0,
    ...extra,
  }) as NavigationObservation;

describe("classifyInitialLoad", () => {
  it("2xx e 3xx passam; 4xx e 5xx falham", () => {
    expect(classifyInitialLoad(response(200), []).status).toBe("passed");
    expect(classifyInitialLoad(response(304), []).status).toBe("passed");
    expect(classifyInitialLoad(response(404), []).status).toBe("failed");
    expect(classifyInitialLoad(response(500), []).status).toBe("failed");
    expect(classifyInitialLoad(response(200, { redirects: 2 }), []).observed).toContain(
      "2 redirects",
    );
  });

  it("DNS, recusa, TLS, timeout e reset são inconclusivos, nunca falha do app", () => {
    const cases: Array<[NavigationObservation, string]> = [
      [error("page.goto: net::ERR_NAME_NOT_RESOLVED at https://x/"), "dns_not_found"],
      [error("net::ERR_CONNECTION_REFUSED"), "connection_refused"],
      [error("net::ERR_CERT_AUTHORITY_INVALID"), "tls_error"],
      [error("net::ERR_SSL_PROTOCOL_ERROR"), "tls_error"],
      [error("net::ERR_CONNECTION_RESET"), "connection_reset"],
      [error("net::ERR_TOO_MANY_REDIRECTS"), "too_many_redirects"],
      [error("", { timedOut: true }), "navigation_timeout"],
      [error("", { crashed: true }), "page_crashed"],
      [error("net::ERR_ALGO_NOVO"), "navigation_failed"],
      [{ kind: "request_limit" }, "request_limit"],
    ];
    for (const [obs, reason] of cases) {
      const outcome = classifyInitialLoad(obs, []);
      expect(outcome.status).toBe("inconclusive");
      expect(outcome.inconclusiveReason).toBe(reason);
      expect(outcome.blockedByPolicy).toBe(false);
    }
  });

  it("falha de túnel SEM registro do proxy: inconclusivo e sem a flag", () => {
    const obs = error("net::ERR_TUNNEL_CONNECTION_FAILED", {
      failedHostPort: { host: "internal.dino-lab.test", port: 443 },
    });
    const outcome = classifyInitialLoad(obs, []);
    expect(outcome.inconclusiveReason).toBe("tunnel_failed");
    expect(outcome.blockedByPolicy).toBe(false);
  });

  it("falha de túnel COM registro do mesmo host+porta: blocked_by_policy", () => {
    const obs = error("net::ERR_TUNNEL_CONNECTION_FAILED", {
      failedHostPort: { host: "Internal.Dino-Lab.test", port: 443 },
    });
    const outcome = classifyInitialLoad(obs, [denial("internal.dino-lab.test", 443)]);
    expect(outcome.status).toBe("inconclusive");
    expect(outcome.blockedByPolicy).toBe(true);
    expect(outcome.inconclusiveReason).toBe("blocked_by_policy");
  });

  it("registro de OUTRO host ou OUTRA porta não confirma", () => {
    const obs = error("net::ERR_TUNNEL_CONNECTION_FAILED", {
      failedHostPort: { host: "internal.dino-lab.test", port: 443 },
    });
    expect(classifyInitialLoad(obs, [denial("outro.dino-lab.test", 443)]).blockedByPolicy).toBe(
      false,
    );
    expect(classifyInitialLoad(obs, [denial("internal.dino-lab.test", 80)]).blockedByPolicy).toBe(
      false,
    );
  });

  it("negação HTTP (cabeçalho do proxy): só com registro vira blocked_by_policy; nunca 'app falhou'", () => {
    const denied = response(403, {
      deniedByProxy: true,
      hostPort: { host: "metadata.dino-lab.test", port: 80 },
    });
    const withLog = classifyInitialLoad(denied, [denial("metadata.dino-lab.test", 80)]);
    expect(withLog).toMatchObject({ status: "inconclusive", blockedByPolicy: true });
    const withoutLog = classifyInitialLoad(denied, []);
    expect(withoutLog).toMatchObject({ status: "inconclusive", blockedByPolicy: false });
  });

  it("os textos são fixos: nada de URL, query nem mensagem de exceção", () => {
    for (const text of Object.values(INCONCLUSIVE_OBSERVED)) {
      expect(text).not.toMatch(/https?:\/\//);
      expect(text).not.toContain("?");
    }
  });
});

describe("codes", () => {
  it("extrai só o código net::ERR_ e ignora o resto da mensagem", () => {
    expect(netErrorCode("page.goto: net::ERR_NAME_NOT_RESOLVED at https://a.test/?token=abc")).toBe(
      "ERR_NAME_NOT_RESOLVED",
    );
    expect(netErrorCode("Timeout 30000ms exceeded")).toBeNull();
    expect(reasonFromNetError(null)).toBe("navigation_failed");
  });

  it("failure de requisição vira código curto, sem URL", () => {
    expect(failureLabel("net::ERR_FAILED")).toBe("ERR_FAILED");
    expect(failureLabel("algo com https://x.test/?token=1")).toBe("request_failed");
    expect(failureLabel(undefined)).toBe("request_failed");
  });
});

describe("classifyInitialLoad com registro de negações incompleto (plano 7.15)", () => {
  it("túnel recusado sem linha e registro incompleto: inconclusivo, sem blocked_by_policy", () => {
    const outcome = classifyInitialLoad(
      error("net::ERR_TUNNEL_CONNECTION_FAILED", {
        failedHostPort: { host: "metadata.dino-lab.test", port: 443 },
      }),
      [],
      false,
    );
    expect(outcome).toMatchObject({
      status: "inconclusive",
      inconclusiveReason: "denial_log_incomplete",
      blockedByPolicy: false,
    });
  });

  it("negação HTTP sem linha e registro incompleto: inconclusivo, sem blocked_by_policy", () => {
    const outcome = classifyInitialLoad(
      response(403, { deniedByProxy: true, hostPort: { host: "x.test", port: 80 } }),
      [],
      false,
    );
    expect(outcome).toMatchObject({
      inconclusiveReason: "denial_log_incomplete",
      blockedByPolicy: false,
    });
  });

  it("com a linha presente, continua blocked_by_policy mesmo com registro incompleto", () => {
    const outcome = classifyInitialLoad(
      error("net::ERR_TUNNEL_CONNECTION_FAILED", {
        failedHostPort: { host: "metadata.dino-lab.test", port: 443 },
      }),
      [denial("metadata.dino-lab.test", 443)],
      false,
    );
    expect(outcome).toMatchObject({
      inconclusiveReason: "blocked_by_policy",
      blockedByPolicy: true,
    });
  });

  it("nunca vira 'passou' nem 'falhou' por causa do registro: erro de rede segue inconclusivo", () => {
    expect(classifyInitialLoad(error("net::ERR_CONNECTION_REFUSED"), [], false).status).toBe(
      "inconclusive",
    );
  });
});
