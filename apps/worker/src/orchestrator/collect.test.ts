import { EventEmitter } from "node:events";

import type { Page } from "playwright-core";
import { describe, expect, it } from "vitest";

import { Collector, DENY_HEADER, hostPortOf, isProxyGenerated } from "./collect";
import type { DenialRecord } from "./denials";

const MAIN_FRAME = { main: true };

function fakePage() {
  const emitter = new EventEmitter();
  const page = {
    on: (event: string, handler: (...args: unknown[]) => void) => emitter.on(event, handler),
    mainFrame: () => MAIN_FRAME,
  } as unknown as Page;
  return { page, emit: (event: string, payload: unknown) => emitter.emit(event, payload) };
}

function request(
  url: string,
  opts: { nav?: boolean; failure?: string | null; type?: string } = {},
) {
  return {
    url: () => url,
    method: () => "GET",
    resourceType: () => opts.type ?? "script",
    failure: () => (opts.failure ? { errorText: opts.failure } : null),
    isNavigationRequest: () => opts.nav ?? false,
    frame: () => (opts.nav ? MAIN_FRAME : { main: false }),
  };
}

function response(url: string, status: number, headers: Record<string, string> = {}, nav = false) {
  return {
    url: () => url,
    status: () => status,
    headers: () => headers,
    request: () => request(url, { nav }),
  };
}

const denial = (host: string, port: number): DenialRecord => ({
  ts: Date.now(),
  host,
  port,
  reason: "blocked_ip",
});

function consoleMsg(type: string, text: string, url = "", line = 0, column = 0) {
  return {
    type: () => type,
    text: () => text,
    location: () => ({ url, lineNumber: line, columnNumber: column }),
  };
}

describe("Collector", () => {
  it("só guarda console de erro e aviso, com texto e URL sanitizados", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    emit("console", consoleMsg("log", "oi"));
    emit(
      "console",
      consoleMsg(
        "error",
        "falhou em https://api.test/x?token=CANARY123 com a@b.com",
        "https://app.test/a.js?k=CANARY123",
        3,
        9,
      ),
    );
    emit("console", consoleMsg("warning", "cuidado"));
    const snap = collector.snapshot([]);
    expect(snap.console).toHaveLength(2);
    const text = JSON.stringify(snap);
    expect(text).not.toContain("CANARY123");
    expect(text).not.toContain("a@b.com");
    expect(snap.console[0]).toMatchObject({ level: "error", line: 3, column: 9 });
  });

  it("limita as listas e liga o flag de corte", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    for (let i = 0; i < 80; i++) emit("console", consoleMsg("error", `e${i}`));
    for (let i = 0; i < 30; i++)
      emit("pageerror", Object.assign(new Error(`p${i}`), { name: "TypeError" }));
    for (let i = 0; i < 80; i++) emit("response", response(`https://app.test/${i}`, 500));
    for (let i = 0; i < 80; i++)
      emit("requestfailed", request(`https://app.test/f${i}`, { failure: "net::ERR_FAILED" }));
    const snap = collector.snapshot([]);
    expect(snap.console).toHaveLength(50);
    expect(snap.page_errors).toHaveLength(20);
    expect(snap.error_responses).toHaveLength(50);
    expect(snap.failed_requests).toHaveLength(50);
    expect(snap.truncated).toEqual({
      console: true,
      page_errors: true,
      failed_requests: true,
      error_responses: true,
    });
  });

  it("page_errors guardam nome e mensagem, nunca o stack", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    const error = new TypeError("x is undefined");
    error.stack = "TypeError: x\n    at https://app.test/main.js?token=CANARY123:1:1";
    emit("pageerror", error);
    const snap = collector.snapshot([]);
    expect(snap.page_errors[0]).toMatchObject({ name: "TypeError", message: "x is undefined" });
    expect(JSON.stringify(snap)).not.toContain("CANARY123");
  });

  it("negação HTTP do proxy não é erro do app e só ganha a flag com registro", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    emit(
      "response",
      response("http://metadata.dino-lab.test/latest", 403, { [DENY_HEADER]: "blocked_ip" }),
    );
    emit("response", response("https://app.test/api", 500));
    const sem = collector.snapshot([]);
    expect(sem.error_responses.map((e) => e.status)).toEqual([500]);
    expect(sem.failed_requests[0]).toMatchObject({
      failure: "denied_by_egress_proxy",
      blocked_by_policy: false,
    });
    expect(sem.confirmedBlocked).toBe(0);
    const com = collector.snapshot([denial("metadata.dino-lab.test", 80)]);
    expect(com.failed_requests[0]).toMatchObject({ blocked_by_policy: true });
    expect(com.confirmedBlocked).toBe(1);
  });

  it("falha de túnel de subrecurso: flag só com registro do mesmo host e porta", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    emit(
      "requestfailed",
      request("https://internal.dino-lab.test/x.js", {
        failure: "net::ERR_TUNNEL_CONNECTION_FAILED",
      }),
    );
    expect(
      collector.snapshot([denial("internal.dino-lab.test", 80)]).failed_requests[0]
        ?.blocked_by_policy,
    ).toBe(false);
    expect(
      collector.snapshot([denial("internal.dino-lab.test", 443)]).failed_requests[0]
        ?.blocked_by_policy,
    ).toBe(true);
  });

  it("falhas de navegação do frame principal ficam disponíveis para o veredito", () => {
    const { page, emit } = fakePage();
    const collector = new Collector(page);
    collector.attach();
    emit(
      "requestfailed",
      request("https://a.test/", { nav: true, failure: "net::ERR_CONNECTION_REFUSED" }),
    );
    expect(collector.navigationFailures).toEqual([
      { hostPort: { host: "a.test", port: 443 }, errorText: "net::ERR_CONNECTION_REFUSED" },
    ]);
  });

  it("at_ms conta a partir do início da navegação", () => {
    let now = 1_000;
    const { page, emit } = fakePage();
    const collector = new Collector(page, () => now);
    collector.attach();
    collector.markNavigationStart();
    now = 1_250;
    emit("console", consoleMsg("error", "x"));
    expect(collector.snapshot([]).console[0]?.at_ms).toBe(250);
  });
});

describe("hostPortOf", () => {
  it("usa a porta padrão por esquema e recusa outros esquemas", () => {
    expect(hostPortOf("https://a.test/x")).toEqual({ host: "a.test", port: 443 });
    expect(hostPortOf("http://a.test:8080/")).toEqual({ host: "a.test", port: 8080 });
    expect(hostPortOf("data:text/html,x")).toBeNull();
    expect(hostPortOf("não é url")).toBeNull();
  });
});

describe("isProxyGenerated", () => {
  it("só 502/503/504 sem corpo, tipo, Server nem Via", () => {
    expect(isProxyGenerated(502, { "content-length": "0" })).toBe(true);
    expect(isProxyGenerated(504, { "content-length": "0" })).toBe(true);
    expect(isProxyGenerated(500, { "content-length": "0" })).toBe(false);
    expect(isProxyGenerated(502, { "content-length": "10" })).toBe(false);
    expect(isProxyGenerated(502, { "content-length": "0", server: "nginx" })).toBe(false);
    expect(isProxyGenerated(502, { "content-length": "0", "content-type": "text/html" })).toBe(
      false,
    );
    expect(isProxyGenerated(502, { "content-length": "0", via: "1.1 cdn" })).toBe(false);
    expect(isProxyGenerated(502, { "content-length": "0", [DENY_HEADER]: "blocked_ip" })).toBe(
      false,
    );
  });
});
