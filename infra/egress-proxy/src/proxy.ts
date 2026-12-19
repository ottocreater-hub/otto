/**
 * Egress-proxy do Dino (camada L3 do SSRF, plano 5.3/7.4).
 *
 * - Aceita `CONNECT host:443` e HTTP absoluto em `:80`.
 * - Resolve o nome, confere TODOS os IPs com a política compartilhada e conecta no IP conferido.
 * - Negação de política: 403 + `X-Dino-Egress-Deny` + linha em `denials.jsonl`. Falha de DNS/conexão NÃO é negação.
 * - Nunca segue redirecionamentos e nunca registra path, query, cabeçalhos ou corpo.
 */
import http from "node:http";
import net from "node:net";
import type { Duplex } from "node:stream";

import type { DnsResolver } from "@dino/shared/server";

import type { ProxyConfig } from "./config";
import { decideTarget, type Decision, type DenyReason } from "./decide";
import type { DenialLog } from "./denial-log";
import { hostHeaderFor, parseAbsoluteTarget, parseConnectTarget } from "./target";

export const DENY_HEADER = "X-Dino-Egress-Deny";
const DENY_BODY = "Dino egress policy: request denied\n";
const MAX_CONNECT_ATTEMPTS = 4;

export interface ConnectRequest {
  /** Sempre um IP já conferido pela política. */
  address: string;
  port: number;
  timeoutMs: number;
}

export type ConnectFn = (request: ConnectRequest) => Promise<net.Socket>;

export const defaultConnect: ConnectFn = ({ address, port, timeoutMs }) =>
  new Promise((resolve, reject) => {
    const socket = net.connect({ host: address, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("connect_timeout"));
    }, timeoutMs);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.removeAllListeners("error");
      resolve(socket);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      socket.destroy();
      reject(error);
    });
  });

export interface ProxyDeps {
  config: ProxyConfig;
  denialLog: DenialLog;
  resolver?: DnsResolver;
  connect?: ConnectFn;
  log?: (line: string) => void;
}

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

/** Tokens válidos de cabeçalho (RFC 9110 §5.6.2). Qualquer outra coisa em `Connection` é ignorada. */
const HEADER_TOKEN = /^[!#$%&'*+.^_`|~0-9a-z-]+$/;
const MAX_CONNECTION_TOKENS = 64;

/**
 * Cabeçalhos que não podem atravessar o proxy: a lista fixa mais os nomes citados no valor de
 * `Connection` (RFC 9110 §7.6.1). Vale na ida e na volta.
 */
export function hopHeaders(connection: string | readonly string[] | undefined): Set<string> {
  const hop = new Set(HOP_BY_HOP);
  if (connection === undefined) return hop;
  const text = typeof connection === "string" ? connection : connection.join(",");
  for (const raw of text.split(",").slice(0, MAX_CONNECTION_TOKENS)) {
    const token = raw.trim().toLowerCase();
    if (token !== "" && HEADER_TOKEN.test(token)) hop.add(token);
  }
  return hop;
}

/** Texto padrão do status (ex.: 502 Bad Gateway, 504 Gateway Timeout). */
function reasonPhrase(status: number): string {
  return http.STATUS_CODES[status] ?? "Error";
}

function rawResponse(
  status: number,
  reason: string,
  headers: Record<string, string>,
  body: string,
): string {
  const lines = [
    `HTTP/1.1 ${status} ${reason}`,
    ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
  ];
  lines.push(`Content-Length: ${Buffer.byteLength(body)}`, "Connection: close", "", body);
  return lines.join("\r\n");
}

function writeAndClose(socket: Duplex, data: string): void {
  if (socket.destroyed || !socket.writable) {
    socket.destroy();
    return;
  }
  socket.end(data);
}

export function createProxy(deps: ProxyDeps): http.Server {
  const { config, denialLog } = deps;
  const connect = deps.connect ?? defaultConnect;
  const log = deps.log ?? ((line: string) => console.log(line));
  let active = 0;

  const server = http.createServer({
    maxHeaderSize: config.maxHeaderBytes,
    keepAlive: false,
    requestTimeout: 0,
    headersTimeout: 10_000,
  });
  server.keepAliveTimeout = 1000;

  async function denyEvent(host: string, port: number, reason: DenyReason): Promise<void> {
    await denialLog.record({ host, port, reason });
    log(JSON.stringify({ event: "deny", host: host.slice(0, 255), port, reason }));
  }

  /** Decide e conecta no IP conferido. Em falha, devolve o texto de resposta e o motivo. */
  async function openUpstream(
    host: string,
    port: number,
  ): Promise<
    | { ok: true; socket: net.Socket }
    | { ok: false; kind: "deny"; reason: DenyReason }
    | { ok: false; kind: "error"; status: number; reason: string }
  > {
    const decision: Decision = await decideTarget(host, {
      resolver: deps.resolver,
      dnsTimeoutMs: config.dnsTimeoutMs,
      allowCidrs: config.allowCidrs,
    });
    if (decision.action === "deny") return { ok: false, kind: "deny", reason: decision.reason };
    if (decision.action === "error") {
      return { ok: false, kind: "error", status: decision.status, reason: decision.reason };
    }
    for (const address of decision.addresses.slice(0, MAX_CONNECT_ATTEMPTS)) {
      try {
        const socket = await connect({ address, port, timeoutMs: config.connectTimeoutMs });
        return { ok: true, socket };
      } catch {
        // tenta o próximo IP já conferido
      }
    }
    return { ok: false, kind: "error", status: 502, reason: "connect_failed" };
  }

  server.on("connection", (socket) => {
    if (active >= config.maxConnections) {
      socket.on("error", () => undefined);
      writeAndClose(socket, rawResponse(503, "Service Unavailable", {}, ""));
      return;
    }
    active += 1;
    socket.setTimeout(config.idleTimeoutMs, () => socket.destroy());
    socket.once("close", () => {
      active -= 1;
    });
  });

  server.on("clientError", (error: NodeJS.ErrnoException, socket) => {
    if (socket.destroyed || !socket.writable) return;
    const tooBig = error.code === "HPE_HEADER_OVERFLOW";
    writeAndClose(
      socket,
      rawResponse(
        tooBig ? 431 : 400,
        tooBig ? "Request Header Fields Too Large" : "Bad Request",
        {},
        "",
      ),
    );
  });

  // ---- CONNECT host:443 ----
  server.on("connect", (req, duplex, head: Buffer) => {
    const clientSocket = duplex as net.Socket; // em http.Server o CONNECT sempre chega num net.Socket
    clientSocket.on("error", () => clientSocket.destroy());
    void (async () => {
      const target = parseConnectTarget(req.url ?? "");
      if (!target) {
        writeAndClose(clientSocket, rawResponse(400, "Bad Request", {}, ""));
        return;
      }
      if (target.port !== 443 || !config.allowedPorts.has(443)) {
        await denyEvent(target.host, target.port, "port_not_allowed");
        writeAndClose(
          clientSocket,
          rawResponse(403, "Forbidden", { [DENY_HEADER]: "port_not_allowed" }, DENY_BODY),
        );
        return;
      }
      const upstream = await openUpstream(target.host, target.port);
      if (!upstream.ok) {
        if (upstream.kind === "deny") {
          await denyEvent(target.host, target.port, upstream.reason);
          writeAndClose(
            clientSocket,
            rawResponse(403, "Forbidden", { [DENY_HEADER]: upstream.reason }, DENY_BODY),
          );
        } else {
          writeAndClose(
            clientSocket,
            rawResponse(upstream.status, reasonPhrase(upstream.status), {}, ""),
          );
        }
        return;
      }
      if (clientSocket.destroyed) {
        upstream.socket.destroy();
        return;
      }
      tunnel(clientSocket, upstream.socket, head);
    })();
  });

  function tunnel(client: net.Socket, upstream: net.Socket, head: Buffer): void {
    let bytes = 0;
    const closeBoth = (): void => {
      client.destroy();
      upstream.destroy();
    };
    const count = (chunk: Buffer): void => {
      bytes += chunk.length;
      if (bytes > config.maxBytesPerConnection) closeBoth();
    };
    client.on("data", count);
    upstream.on("data", count);
    upstream.on("error", closeBoth);
    client.on("error", closeBoth);
    upstream.setTimeout(config.idleTimeoutMs, closeBoth);
    client.setTimeout(config.idleTimeoutMs, closeBoth);
    client.once("close", () => upstream.destroy());
    upstream.once("close", () => client.destroy());
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length > 0) upstream.write(head);
    client.pipe(upstream);
    upstream.pipe(client);
  }

  // ---- HTTP absoluto em :80 ----
  server.on("request", (req, res) => {
    void handleRequest(req, res);
  });

  function sendPlain(
    res: http.ServerResponse,
    status: number,
    headers: Record<string, string>,
    body: string,
  ): void {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(status, {
      ...headers,
      "Content-Length": String(Buffer.byteLength(body)),
      Connection: "close",
    });
    res.end(body);
  }

  async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    res.on("error", () => undefined);
    req.on("error", () => res.destroy());
    const method = (req.method ?? "").toUpperCase();
    const target = parseAbsoluteTarget(req.url ?? "");
    if (target.kind === "bad") {
      sendPlain(res, 400, {}, "");
      return;
    }
    const denyNow = async (host: string, port: number, reason: DenyReason): Promise<void> => {
      await denyEvent(host, port, reason);
      sendPlain(res, 403, { [DENY_HEADER]: reason, "Content-Type": "text/plain" }, DENY_BODY);
    };
    if (target.kind === "userinfo") {
      await denyNow(target.host, target.port, "userinfo_not_allowed");
      return;
    }
    if (target.port !== 80 || !config.allowedPorts.has(80)) {
      await denyNow(target.host, target.port, "port_not_allowed");
      return;
    }
    if (method === "TRACE" || method === "TRACK") {
      await denyNow(target.host, target.port, "method_not_allowed");
      return;
    }
    const upstream = await openUpstream(target.host, target.port);
    if (!upstream.ok) {
      if (upstream.kind === "deny") await denyNow(target.host, target.port, upstream.reason);
      else sendPlain(res, upstream.status, {}, "");
      return;
    }
    forward(req, res, upstream.socket, target.host, target.port, target.path);
  }

  function forward(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    socket: net.Socket,
    host: string,
    port: number,
    path: string,
  ): void {
    const headers: http.OutgoingHttpHeaders = {};
    const requestHop = hopHeaders(req.headers["connection"]);
    for (const [name, value] of Object.entries(req.headers)) {
      const lower = name.toLowerCase();
      if (requestHop.has(lower) || lower === "host") continue;
      headers[lower] = value;
    }
    headers["host"] = hostHeaderFor(host, port);
    headers["connection"] = "close";

    let bytes = 0;
    // O Agent entrega o socket JÁ conectado no IP conferido; `host` também aponta para esse IP,
    // de modo que nem um caminho inesperado do Node resolveria o nome de novo.
    const agent = new http.Agent({ keepAlive: false });
    agent.createConnection = () => socket;
    const out = http.request({
      host: socket.remoteAddress ?? "0.0.0.0",
      port,
      method: req.method ?? "GET",
      path,
      headers,
      setHost: false,
      agent,
    });
    out.setTimeout(config.idleTimeoutMs, () => out.destroy(new Error("idle_timeout")));
    out.on("error", () => {
      socket.destroy();
      if (res.headersSent) res.destroy();
      else sendPlain(res, 502, {}, "");
    });
    out.on("response", (inc) => {
      const responseHeaders: http.OutgoingHttpHeaders = {};
      const responseHop = hopHeaders(inc.headers["connection"]);
      for (const [name, value] of Object.entries(inc.headers)) {
        const lower = name.toLowerCase();
        if (responseHop.has(lower)) continue;
        // O alvo nunca pode forjar um sinal do proxy.
        if (lower.startsWith("x-dino-egress-")) continue;
        if (value !== undefined) responseHeaders[lower] = value;
      }
      responseHeaders["connection"] = "close";
      res.writeHead(inc.statusCode ?? 502, responseHeaders);
      inc.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > config.maxBytesPerConnection) {
          inc.destroy();
          res.destroy();
        }
      });
      inc.on("error", () => res.destroy());
      inc.pipe(res);
    });
    res.on("close", () => {
      out.destroy();
      socket.destroy();
    });
    req.pipe(out);
  }

  return server;
}
