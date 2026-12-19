import { mkdtemp, readFile, rm } from "node:fs/promises";
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { DnsResolver } from "@dino/shared/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadConfig, type ProxyConfig } from "./config";
import { createFileDenialLog } from "./denial-log";
import { createProxy, hopHeaders, type ConnectRequest } from "./proxy";

/** IP "público" de mentira usado só como resultado de DNS; a conexão real vai para um servidor local. */
const PUBLIC_IP = "8.8.8.8";

interface Harness {
  proxyPort: number;
  connects: ConnectRequest[];
  resolverCalls: string[];
  denialsPath: string;
  stdout: string[];
  close(): Promise<void>;
}

let harness: Harness;
let upstream: http.Server;
let upstreamPort: number;
let upstreamSeen: http.IncomingHttpHeaders[];
let upstreamExtraHeaders: Record<string, string>;
let tempDir: string;

async function listen(server: net.Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

async function start(
  table: Record<string, string[][]>,
  envOverrides: Record<string, string> = {},
  resolverOverride?: DnsResolver,
): Promise<Harness> {
  const loaded = loadConfig({
    EGRESS_LISTEN_HOST: "127.0.0.1",
    EGRESS_LISTEN_PORT: "3128",
    EGRESS_DNS_TIMEOUT_MS: "300",
    EGRESS_CONNECT_TIMEOUT_MS: "500",
    EGRESS_IDLE_TIMEOUT_MS: "1500",
    ...envOverrides,
  });
  if (!loaded.ok) throw new Error(loaded.error);
  const denialsPath = join(tempDir, "events", "denials.jsonl");
  const config: ProxyConfig = loaded.config;
  const connects: ConnectRequest[] = [];
  const resolverCalls: string[] = [];
  const stdout: string[] = [];
  const counters = new Map<string, number>();

  const resolver: DnsResolver = async (host, family) => {
    resolverCalls.push(`${host}/${family}`);
    const rounds = table[host];
    if (!rounds) throw Object.assign(new Error("nx"), { code: "ENOTFOUND" });
    // Cada consulta (host, família) avança na lista: simula DNS que muda de resposta (rebinding).
    const key = `${host}/${family}`;
    const index = counters.get(key) ?? 0;
    counters.set(key, index + 1);
    if (family === 6) return [];
    return rounds[Math.min(index, rounds.length - 1)] ?? [];
  };

  const proxy = createProxy({
    config,
    denialLog: createFileDenialLog(denialsPath, () => undefined),
    resolver: resolverOverride ?? resolver,
    log: (line) => stdout.push(line),
    connect: async (request) => {
      connects.push(request);
      return net.connect({ host: "127.0.0.1", port: upstreamPort });
    },
  });
  const proxyPort = await listen(proxy);
  return {
    proxyPort,
    connects,
    resolverCalls,
    denialsPath,
    stdout,
    close: () => new Promise<void>((resolve) => proxy.close(() => resolve())),
  };
}

/** Envia bytes crus ao proxy e devolve tudo o que ele respondeu até fechar. */
/**
 * Manda `payload` cru para o proxy e devolve tudo que chegar até o servidor fechar a conexão.
 * Não há janela fixa: o teto (`ceilingMs`) só existe para o teste não travar. Terminar por tempo curto fazia o teste
 * ler "" quando o processo ficava parado por alguns segundos (a resposta já estava no socket, mas o timer vencia antes).
 * - Requisições em forma absoluta (`GET http://…`) ganham `Connection: close` (se não trouxerem o cabeçalho), então
 *   o proxy fecha ao terminar e o teste não espera.
 * - Um CONNECT sem nada depois do cabeçalho termina 250 ms depois do `200 Connection Established` (o túnel fica aberto
 *   de propósito); o temporizador só começa quando a resposta já chegou.
 */
function raw(port: number, payload: string, ceilingMs = 20_000): Promise<string> {
  const headEnd = payload.indexOf("\r\n\r\n");
  const absolute = /^[A-Z]+ http:\/\//.test(payload);
  const body =
    absolute && headEnd >= 0 && !/\r\nconnection:/i.test(payload.slice(0, headEnd))
      ? `${payload.slice(0, headEnd)}\r\nConnection: close${payload.slice(headEnd)}`
      : payload;
  const tunnelOnly =
    payload.startsWith("CONNECT ") && headEnd >= 0 && payload.length === headEnd + 4;
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const chunks: Buffer[] = [];
    let quiet: NodeJS.Timeout | undefined;
    const ceiling = setTimeout(() => socket.destroy(), ceilingMs);
    socket.on("data", (chunk) => {
      chunks.push(chunk);
      if (tunnelOnly) {
        clearTimeout(quiet);
        const text = Buffer.concat(chunks).toString("latin1");
        if (text.startsWith("HTTP/1.1 200 Connection Established\r\n\r\n")) {
          quiet = setTimeout(() => socket.destroy(), 250);
        }
      }
    });
    socket.on("error", () => undefined);
    socket.on("close", () => {
      clearTimeout(ceiling);
      clearTimeout(quiet);
      resolve(Buffer.concat(chunks).toString("latin1"));
    });
    socket.write(body);
  });
}

async function denials(): Promise<Array<Record<string, unknown>>> {
  const text = await readFile(harness.denialsPath, "utf8").catch(() => "");
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "egress-"));
  upstreamSeen = [];
  upstreamExtraHeaders = {};
  upstream = http.createServer((req, res) => {
    upstreamSeen.push(req.headers);
    res.writeHead(200, { "Content-Type": "text/plain", ...upstreamExtraHeaders });
    res.end("upstream-ok");
  });
  upstreamPort = await listen(upstream);
});

afterEach(async () => {
  await harness?.close();
  await new Promise<void>((resolve) => upstream.close(() => resolve()));
  await rm(tempDir, { recursive: true, force: true });
});

describe("CONNECT", () => {
  it("abre o túnel para nome público e conecta no IP conferido, na porta pedida", async () => {
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = await raw(
      harness.proxyPort,
      "CONNECT public.dino-lab.test:443 HTTP/1.1\r\nHost: public.dino-lab.test:443\r\n\r\nGET /x HTTP/1.1\r\nHost: public.dino-lab.test\r\nConnection: close\r\n\r\n",
    );
    expect(response).toContain("HTTP/1.1 200 Connection Established");
    expect(response).toContain("upstream-ok");
    expect(harness.connects).toEqual([{ address: PUBLIC_IP, port: 443, timeoutMs: 500 }]);
    expect(await denials()).toEqual([]);
  });

  it("DNS rebinding: a segunda resposta (privada) nunca recebe conexão", async () => {
    harness = await start({ "flip.dino-lab.test": [[PUBLIC_IP], ["169.254.169.254"]] });
    const response = await raw(
      harness.proxyPort,
      "CONNECT flip.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toContain("200 Connection Established");
    // Uma única resolução A + uma AAAA: não houve segunda consulta antes de conectar.
    expect(harness.resolverCalls.filter((call) => call.endsWith("/4"))).toHaveLength(1);
    expect(harness.connects.map((c) => c.address)).toEqual([PUBLIC_IP]);
  });

  it("nega quando QUALQUER IP resolvido é privado e não conecta em nenhum", async () => {
    harness = await start({ "multi.dino-lab.test": [[PUBLIC_IP, "10.250.0.10"]] });
    const response = await raw(
      harness.proxyPort,
      "CONNECT multi.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 403 Forbidden/);
    expect(response.toLowerCase()).toContain("x-dino-egress-deny: blocked_ip");
    expect(harness.connects).toEqual([]);
    expect(await denials()).toMatchObject([
      { host: "multi.dino-lab.test", port: 443, reason: "blocked_ip" },
    ]);
  });

  it.each([
    ["169.254.169.254", "169.254.169.254:443"],
    ["127.0.0.1", "127.0.0.1:443"],
    ["literal decimal", "2130706433:443"],
    ["IPv6 loopback", "[::1]:443"],
    ["IPv6 mapeado", "[::ffff:127.0.0.1]:443"],
    ["nome sem ponto", "fake-internal:443"],
    ["localhost", "localhost:443"],
  ])("nega %s com 403, cabeçalho e registro", async (_label, authority) => {
    harness = await start({});
    const response = await raw(
      harness.proxyPort,
      `CONNECT ${authority} HTTP/1.1\r\nHost: x\r\n\r\n`,
    );
    expect(response).toMatch(/^HTTP\/1\.1 403 Forbidden/);
    expect(response.toLowerCase()).toContain("x-dino-egress-deny:");
    expect(harness.connects).toEqual([]);
    expect(harness.resolverCalls).toEqual([]);
    expect(await denials()).toHaveLength(1);
  });

  it.each(["22", "80", "8080", "25", "6379"])(
    "nega porta %s mesmo em host público",
    async (port) => {
      harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
      const response = await raw(
        harness.proxyPort,
        `CONNECT public.dino-lab.test:${port} HTTP/1.1\r\nHost: x\r\n\r\n`,
      );
      expect(response.toLowerCase()).toContain("x-dino-egress-deny: port_not_allowed");
      expect(harness.connects).toEqual([]);
      expect(harness.resolverCalls).toEqual([]);
      expect(await denials()).toMatchObject([{ port: Number(port), reason: "port_not_allowed" }]);
    },
  );

  it.each(["example.com:0", "example.com", "example.com:443;x", "user@example.com:443"])(
    "alvo malformado %j responde 400 e não vira negação",
    async (target) => {
      harness = await start({});
      const response = await raw(
        harness.proxyPort,
        `CONNECT ${target} HTTP/1.1\r\nHost: x\r\n\r\n`,
      );
      expect(response).toMatch(/^HTTP\/1\.1 400/);
      expect(response.toLowerCase()).not.toContain("x-dino-egress-deny");
      expect(await denials()).toEqual([]);
      expect(harness.connects).toEqual([]);
    },
  );

  it("falha de DNS responde 502 sem cabeçalho de negação nem registro", async () => {
    harness = await start({});
    const response = await raw(
      harness.proxyPort,
      "CONNECT nx.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 502/);
    expect(response.toLowerCase()).not.toContain("x-dino-egress-deny");
    expect(await denials()).toEqual([]);
  });

  it("DNS que não responde vira 504 Gateway Timeout; 502 continua Bad Gateway", async () => {
    harness = await start({}, {}, () => new Promise(() => undefined));
    const timeout = await raw(
      harness.proxyPort,
      "CONNECT slow.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(timeout).toMatch(/^HTTP\/1\.1 504 Gateway Timeout\r\n/);
    expect(timeout.toLowerCase()).not.toContain("x-dino-egress-deny");
    const absolute = await raw(
      harness.proxyPort,
      "GET http://slow.dino-lab.test/ HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(absolute).toMatch(/^HTTP\/1\.1 504 Gateway Timeout\r\n/);
    expect(await denials()).toEqual([]);

    await harness.close();
    harness = await start({});
    const bad = await raw(
      harness.proxyPort,
      "CONNECT nx.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(bad).toMatch(/^HTTP\/1\.1 502 Bad Gateway\r\n/);
  });

  it("recusa conexões além do limite com 503", async () => {
    harness = await start({}, { EGRESS_MAX_CONN: "1" });
    const holder = net.connect({ host: "127.0.0.1", port: harness.proxyPort });
    holder.on("error", () => undefined);
    await new Promise((resolve) => holder.once("connect", resolve));
    const response = await raw(
      harness.proxyPort,
      "CONNECT example.com:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 503/);
    holder.destroy();
  });

  it("cabeçalho acima do limite responde 431", async () => {
    harness = await start({}, { EGRESS_MAX_HEADER_BYTES: "2048" });
    const response = await raw(
      harness.proxyPort,
      `GET http://public.dino-lab.test/ HTTP/1.1\r\nX-Big: ${"a".repeat(5000)}\r\n\r\n`,
    );
    expect(response).toMatch(/^HTTP\/1\.1 431/);
  });
});

describe("limites do túnel", () => {
  it("corta o túnel quando passa do limite de bytes", async () => {
    upstream.removeAllListeners("request");
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] }, { EGRESS_MAX_BYTES: "2048" });
    const flood = net.createServer((socket) => {
      socket.on("error", () => undefined);
      socket.write(Buffer.alloc(200_000, 0x61));
    });
    const floodPort = await listen(flood);
    await harness.close();
    const loaded = loadConfig({ EGRESS_MAX_BYTES: "2048", EGRESS_LISTEN_HOST: "127.0.0.1" });
    if (!loaded.ok) throw new Error(loaded.error);
    const proxy = createProxy({
      config: loaded.config,
      denialLog: createFileDenialLog(join(tempDir, "x", "d.jsonl"), () => undefined),
      resolver: async (_host, family) => (family === 4 ? [PUBLIC_IP] : []),
      connect: async () => net.connect({ host: "127.0.0.1", port: floodPort }),
      log: () => undefined,
    });
    const port = await listen(proxy);
    const response = await raw(
      port,
      "CONNECT public.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response.length).toBeLessThan(100_000);
    harness = {
      ...harness,
      close: () => new Promise<void>((resolve) => proxy.close(() => resolve())),
    };
    await new Promise<void>((resolve) => flood.close(() => resolve()));
  });

  it("fecha o túnel parado depois do tempo ocioso", async () => {
    harness = await start(
      { "public.dino-lab.test": [[PUBLIC_IP]] },
      { EGRESS_IDLE_TIMEOUT_MS: "300" },
    );
    const started = Date.now();
    const socket = net.connect({ host: "127.0.0.1", port: harness.proxyPort });
    await new Promise<void>((resolve) => {
      socket.on("error", () => undefined);
      socket.resume(); // sem ler, o Node não percebe o fechamento do outro lado
      socket.on("close", () => resolve());
      socket.write("CONNECT public.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n");
    });
    const elapsed = Date.now() - started;
    // Fechou por ociosidade (300 ms configurados) e não por outro motivo: nem antes do tempo...
    expect(elapsed).toBeGreaterThanOrEqual(250);
    // ...nem só no padrão de 30 s. O teto é largo de propósito: um relógio de parede apertado (3 s) falhava quando a
    // máquina congelava por alguns segundos, sem relação com o proxy.
    expect(elapsed).toBeLessThan(20_000);
  });
});

describe("HTTP absoluto", () => {
  it("encaminha GET :80, reescreve Host e remove cabeçalhos do proxy", async () => {
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = await raw(
      harness.proxyPort,
      "GET http://public.dino-lab.test/ok?a=1 HTTP/1.1\r\nHost: evil.example\r\nProxy-Authorization: Basic abc\r\nProxy-Connection: keep-alive\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 200/);
    expect(response).toContain("upstream-ok");
    expect(upstreamSeen[0]?.host).toBe("public.dino-lab.test");
    expect(upstreamSeen[0]?.["proxy-authorization"]).toBeUndefined();
    expect(upstreamSeen[0]?.["proxy-connection"]).toBeUndefined();
    expect(harness.connects).toEqual([{ address: PUBLIC_IP, port: 80, timeoutMs: 500 }]);
  });

  it("remove na ida os cabeçalhos listados em Connection e mantém os demais", async () => {
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = await raw(
      harness.proxyPort,
      "GET http://public.dino-lab.test/ HTTP/1.1\r\nHost: x\r\nConnection: X-Hop-One, keep-alive,  x-hop-two\r\nX-Hop-One: 1\r\nX-Hop-Two: 2\r\nX-Keep: yes\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 200/);
    expect(upstreamSeen[0]?.["x-hop-one"]).toBeUndefined();
    expect(upstreamSeen[0]?.["x-hop-two"]).toBeUndefined();
    expect(upstreamSeen[0]?.["x-keep"]).toBe("yes");
    expect(upstreamSeen[0]?.["connection"]).toBe("close");
  });

  it("remove na volta os cabeçalhos listados em Connection pelo alvo", async () => {
    upstreamExtraHeaders = { Connection: "X-Hop, close", "X-Hop": "1", "X-Keep": "yes" };
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = (
      await raw(harness.proxyPort, "GET http://public.dino-lab.test/ HTTP/1.1\r\nHost: x\r\n\r\n")
    ).toLowerCase();
    expect(response).toMatch(/^http\/1\.1 200/);
    expect(response).not.toContain("x-hop");
    expect(response).toContain("x-keep: yes");
  });

  it("remove X-Dino-Egress-* vindo do alvo e mantém o resto", async () => {
    upstreamExtraHeaders = {
      "X-Dino-Egress-Deny": "blocked_ip",
      "x-dino-egress-extra": "1",
      "X-Keep": "yes",
    };
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = (
      await raw(harness.proxyPort, "GET http://public.dino-lab.test/ HTTP/1.1\r\nHost: x\r\n\r\n")
    ).toLowerCase();
    expect(response).toMatch(/^http\/1\.1 200/);
    expect(response).not.toContain("x-dino-egress");
    expect(response).toContain("x-keep: yes");
  });

  it("nega IP privado resolvido com 403 + cabeçalho + registro, sem path nem query", async () => {
    harness = await start({ "internal.dino-lab.test": [["10.250.0.10"]] });
    const response = await raw(
      harness.proxyPort,
      "GET http://internal.dino-lab.test/secret/CANARY123?token=CANARY123 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 403/);
    expect(response.toLowerCase()).toContain("x-dino-egress-deny: blocked_ip");
    expect(harness.connects).toEqual([]);
    const text = await readFile(harness.denialsPath, "utf8");
    expect(text).not.toContain("CANARY123");
    expect(text).not.toContain("secret");
    expect(harness.stdout.join("\n")).not.toContain("CANARY123");
    const [entry] = await denials();
    expect(Object.keys(entry ?? {}).sort()).toEqual(["host", "port", "reason", "ts"]);
    expect(entry).toMatchObject({ host: "internal.dino-lab.test", port: 80, reason: "blocked_ip" });
    expect(Number.isNaN(Date.parse(String(entry?.["ts"])))).toBe(false);
  });

  it.each([
    ["porta 8080", "GET http://public.dino-lab.test:8080/ HTTP/1.1", "port_not_allowed"],
    ["porta 443", "GET http://public.dino-lab.test:443/ HTTP/1.1", "port_not_allowed"],
    ["userinfo", "GET http://user:pw@public.dino-lab.test/ HTTP/1.1", "userinfo_not_allowed"],
    ["TRACE", "TRACE http://public.dino-lab.test/ HTTP/1.1", "method_not_allowed"],
    ["IP literal", "GET http://169.254.169.254/latest/meta-data/ HTTP/1.1", "blocked_ip"],
    ["decimal", "GET http://2130706433/ HTTP/1.1", "ip_literal_non_canonical"],
  ])("nega %s", async (_label, requestLine, reason) => {
    harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
    const response = await raw(harness.proxyPort, `${requestLine}\r\nHost: x\r\n\r\n`);
    expect(response).toMatch(/^HTTP\/1\.1 403/);
    expect(response.toLowerCase()).toContain(`x-dino-egress-deny: ${reason}`);
    expect(harness.connects).toEqual([]);
    expect((await denials())[0]?.["reason"]).toBe(reason);
  });

  it.each(["GET / HTTP/1.1", "GET https://public.dino-lab.test/ HTTP/1.1", "GET * HTTP/1.1"])(
    "forma inválida %j responde 400 sem negação",
    async (requestLine) => {
      harness = await start({ "public.dino-lab.test": [[PUBLIC_IP]] });
      const response = await raw(
        harness.proxyPort,
        `${requestLine}\r\nHost: public.dino-lab.test\r\n\r\n`,
      );
      expect(response).toMatch(/^HTTP\/1\.1 400/);
      expect(await denials()).toEqual([]);
      expect(harness.connects).toEqual([]);
    },
  );

  it("com EGRESS_ALLOWED_PORTS=443, HTTP em :80 é negado", async () => {
    harness = await start(
      { "public.dino-lab.test": [[PUBLIC_IP]] },
      { EGRESS_ALLOWED_PORTS: "443" },
    );
    const response = await raw(
      harness.proxyPort,
      "GET http://public.dino-lab.test/ HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response.toLowerCase()).toContain("x-dino-egress-deny: port_not_allowed");
  });
});

describe("CIDR de laboratório", () => {
  it("em test, IP do CIDR é aceito; fora dele continua negado", async () => {
    harness = await start(
      { "public.dino-lab.test": [["172.31.80.10"]], "internal.dino-lab.test": [["10.250.0.10"]] },
      { DINO_ENV: "test", EGRESS_TEST_ALLOW_CIDR: "172.31.80.0/24" },
    );
    const ok = await raw(
      harness.proxyPort,
      "CONNECT public.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(ok).toContain("200 Connection Established");
    expect(harness.connects[0]?.address).toBe("172.31.80.10");
    const denied = await raw(
      harness.proxyPort,
      "CONNECT internal.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(denied).toMatch(/^HTTP\/1\.1 403/);
  });

  it("sem o CIDR, o mesmo IP privado é negado", async () => {
    harness = await start({ "public.dino-lab.test": [["172.31.80.10"]] });
    const response = await raw(
      harness.proxyPort,
      "CONNECT public.dino-lab.test:443 HTTP/1.1\r\nHost: x\r\n\r\n",
    );
    expect(response).toMatch(/^HTTP\/1\.1 403/);
  });
});

describe("hopHeaders", () => {
  it("junta a lista fixa com os nomes citados em Connection, sem diferenciar maiúsculas", () => {
    const hop = hopHeaders("Close,  X-Foo ,x-BAR");
    for (const name of ["connection", "te", "upgrade", "x-foo", "x-bar", "close"]) {
      expect(hop.has(name)).toBe(true);
    }
    expect(hop.has("x-keep")).toBe(false);
  });

  it("ignora itens que não são tokens de cabeçalho e aceita lista de valores", () => {
    const hop = hopHeaders(["a b", "x-ok", "ç", 'bad"quote', ""]);
    expect(hop.has("x-ok")).toBe(true);
    expect(hop.has("a b")).toBe(false);
    expect(hop.has("ç")).toBe(false);
    expect(hop.size).toBe(hopHeaders(undefined).size + 1);
  });

  it("limita a quantidade de itens lidos", () => {
    const names = Array.from({ length: 500 }, (_v, i) => `x-h${i}`).join(",");
    expect(hopHeaders(names).size).toBeLessThan(hopHeaders(undefined).size + 100);
  });
});
