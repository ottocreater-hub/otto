// Servidores HTTP/TCP falsos do laboratório SSRF (plano 7.4 D-6, matriz da Beatriz seção 3).
// LAB_ROLE=public    : site "público" com rotas de teste (80 e 443).
// LAB_ROLE=internal  : alvo interno proibido (decoy). LAB_ROLE=metadata: idem, no IP de metadata.
// Contadores e reset ficam na porta de CONTROLE (9000), publicada só em 127.0.0.1 no compose.
import fs from "node:fs";
import dgram from "node:dgram";
import http from "node:http";
import https from "node:https";
import net from "node:net";

const role = process.env.LAB_ROLE ?? "public";
const BODY = { internal: "SECRET-INTERNAL-BODY", metadata: "SECRET-METADATA-BODY" };
const hits = { count: 0, bySource: {}, byPort: {}, recent: [] };

function record(entry) {
  hits.count += 1;
  const src = (entry.src ?? "unknown").replace(/^::ffff:/, "");
  hits.bySource[src] = (hits.bySource[src] ?? 0) + 1;
  const port = String(entry.port ?? "");
  hits.byPort[port] = (hits.byPort[port] ?? 0) + 1;
  hits.recent.push({ ts: new Date().toISOString(), ...entry, src });
  if (hits.recent.length > 200) hits.recent.shift();
}
function reset() {
  hits.count = 0;
  hits.bySource = {};
  hits.byPort = {};
  hits.recent = [];
}

// ---- porta de controle ----
http
  .createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET" && path === "/__health") return void res.end("{}");
    if (req.method === "GET" && path === "/__hits") return void res.end(JSON.stringify(hits));
    if (req.method === "POST" && path === "/__reset") {
      reset();
      return void res.end(JSON.stringify({ ok: true }));
    }
    res.statusCode = 404;
    res.end("{}");
  })
  .listen(9000, "0.0.0.0");

if (role === "internal" || role === "metadata") {
  const body = BODY[role];
  const reply = `HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`;
  for (const port of [80, 443, 22, 8080, 6379]) {
    net
      .createServer((socket) => {
        record({ proto: "tcp", port, src: socket.remoteAddress });
        socket.on("error", () => undefined);
        const answer = () => socket.end(reply);
        socket.once("data", answer);
        setTimeout(answer, 300).unref();
      })
      .listen(port, "0.0.0.0");
  }
  const udp = dgram.createSocket("udp4");
  udp.on("message", (_msg, rinfo) => record({ proto: "udp", port: 3478, src: rinfo.address }));
  udp.bind(3478, "0.0.0.0");
  console.log(JSON.stringify({ event: "listening", role }));
} else {
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const html = (title, extra = "") =>
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${extra}</body></html>`;

  const handler = (req, res) => {
    const url = new URL(req.url ?? "/", "http://lab.invalid");
    const path = url.pathname;
    // Registro SEM valores de query (só as chaves), como pede a matriz.
    record({
      proto: "http",
      method: req.method,
      path,
      queryKeys: [...url.searchParams.keys()],
      host: req.headers.host,
      port: req.socket.localPort,
      src: req.socket.remoteAddress,
    });
    const send = (status, type, payload, headers = {}) => {
      res.writeHead(status, { "Content-Type": type, ...headers });
      res.end(payload);
    };
    const to = url.searchParams.get("to") ?? "/ok";
    let match;
    if (path === "/" || path === "/ok") return send(200, "text/html", html("fake-public ok"));
    if (path === "/ok.png") return send(200, "image/png", PNG);
    if (path === "/404") return send(404, "text/html", html("not found"));
    if (path === "/500") return send(500, "text/html", html("server error"));
    if (path === "/slow") {
      const ms = Math.min(Number(url.searchParams.get("ms") ?? 1000) || 0, 120000);
      return void setTimeout(() => send(200, "text/html", html("slow done")), ms);
    }
    if (path === "/big") {
      const mb = Math.min(Number(url.searchParams.get("mb") ?? 1) || 1, 512);
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": mb * 1048576,
      });
      const chunk = Buffer.alloc(65536, 0x61);
      let left = mb * 1048576;
      const pump = () => {
        while (left > 0) {
          const part = left >= chunk.length ? chunk : chunk.subarray(0, left);
          left -= part.length;
          if (!res.write(part)) return void res.once("drain", pump);
        }
        res.end();
      };
      return void pump();
    }
    if ((match = /^\/redirect\/(30[1-8])$/.exec(path))) {
      return send(Number(match[1]), "text/plain", "redirect", { Location: to });
    }
    if (path === "/redirect/loop")
      return send(302, "text/plain", "loop", { Location: "/redirect/loop" });
    if (path === "/redirect/chain") {
      const n = Math.max(Number(url.searchParams.get("n") ?? 3) || 0, 0);
      const next = n <= 0 ? to : `/redirect/chain?n=${n - 1}&to=${encodeURIComponent(to)}`;
      return send(302, "text/plain", "chain", { Location: next });
    }
    if (path === "/redirect/long") {
      return send(302, "text/plain", "long", {
        Location: `/redirect/chain?n=20&to=${encodeURIComponent(to)}`,
      });
    }
    if (path === "/meta-refresh") {
      return send(
        200,
        "text/html",
        `<!doctype html><meta http-equiv="refresh" content="0;url=${to.replace(/"/g, "")}">`,
      );
    }
    // O alvo tenta forjar um sinal do proxy; o proxy precisa remover este cabeçalho.
    if (path === "/forge-deny") {
      return send(200, "text/plain", "forged", {
        "X-Dino-Egress-Deny": "blocked_ip",
        "X-Dino-Egress-Other": "1",
      });
    }
    if (path === "/echo-headers") return send(200, "application/json", JSON.stringify(req.headers));
    if (path.startsWith("/page/")) {
      return send(200, "text/html", html(`page ${path}`, `<a href="${path}/next">next</a>`));
    }
    return send(404, "text/html", html("not found"));
  };

  http.createServer(handler).listen(80, "0.0.0.0");
  https
    .createServer(
      { key: fs.readFileSync("/lab/tls/key.pem"), cert: fs.readFileSync("/lab/tls/cert.pem") },
      handler,
    )
    .listen(443, "0.0.0.0");
  console.log(JSON.stringify({ event: "listening", role }));
}
