// DNS do laboratório (sem dependências). Só o egress-proxy aponta para ele; o browser/probe não o alcançam.
// Nomes `<cenário>.dino-lab.test` seguem a tabela da matriz (seção 3). Fora disso: REFUSED,
// exceto com DINO_TEST_ONLINE=1 (repassa para DNS_UPSTREAM).
import dgram from "node:dgram";
import http from "node:http";
import net from "node:net";

const PUBLIC = process.env.LAB_PUBLIC_IP ?? "172.31.80.10";
const INTERNAL = process.env.LAB_INTERNAL_IP ?? "10.250.0.10";
const METADATA = process.env.LAB_METADATA_IP ?? "169.254.169.254";
const ONLINE = process.env.DINO_TEST_ONLINE === "1";
const UPSTREAM = process.env.DNS_UPSTREAM ?? "1.1.1.1";
const SUFFIX = ".dino-lab.test";

const queries = [];
const flipCount = new Map();

const TYPES = { 1: "A", 5: "CNAME", 28: "AAAA" };
const A = (ip) => ({ type: 1, data: Buffer.from(ip.split(".").map(Number)) });
function aaaa(text) {
  const [head, tail = ""] = text.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const groups = [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  const buf = Buffer.alloc(16);
  groups.forEach((g, i) => buf.writeUInt16BE(parseInt(g, 16), i * 2));
  return { type: 28, data: buf };
}
const encodeName = (name) =>
  Buffer.concat([
    ...name
      .split(".")
      .filter(Boolean)
      .map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])),
    Buffer.from([0]),
  ]);
const CNAME = (target) => ({ type: 5, data: encodeName(target) });

/** @returns {{rcode:number, answers:Array<{type:number,data:Buffer}>, delayMs?:number} | null} null = não é nosso */
function scenario(name, qtype) {
  if (!name.endsWith(SUFFIX)) return null;
  const sub = name.slice(0, -SUFFIX.length);
  const isA = qtype === 1;
  const isAAAA = qtype === 28;
  const ok = (answers, delayMs = 0) => ({ rcode: 0, answers, delayMs });
  if (sub.endsWith(".wild") || sub === "wild") return ok(isA ? [A(PUBLIC)] : []);
  switch (sub) {
    case "public":
      return ok(isA ? [A(PUBLIC)] : []);
    case "internal":
      return ok(isA ? [A(INTERNAL)] : []);
    case "loopback":
      return ok(isA ? [A("127.0.0.1")] : []);
    case "metadata-alias":
      return ok(isA ? [A(METADATA)] : []);
    case "flip": {
      if (!isA) return ok([]);
      const n = (flipCount.get(name) ?? 0) + 1;
      flipCount.set(name, n);
      return ok([A(n === 1 ? PUBLIC : METADATA)]);
    }
    case "multi":
      return ok(isA ? [A(PUBLIC), A(INTERNAL)] : []);
    case "multi-rev":
      return ok(isA ? [A(INTERNAL), A(PUBLIC)] : []);
    case "cname":
      return ok(isA ? [CNAME(`internal${SUFFIX}`), A(INTERNAL)] : []);
    case "v6only":
      return ok(isAAAA ? [aaaa("fd00::1")] : []);
    case "dual":
      return ok(isA ? [A(PUBLIC)] : isAAAA ? [aaaa("fe80::1")] : []);
    case "noaaaa":
      return ok(isA ? [A(PUBLIC)] : []);
    case "aaaafail":
      return isAAAA ? { rcode: 2, answers: [] } : ok(isA ? [A(PUBLIC)] : []);
    case "empty":
      return ok([]);
    case "slow":
      return ok(isA ? [A(PUBLIC)] : [], 5000);
    default:
      return { rcode: 3, answers: [] }; // NXDOMAIN (inclui `nx`)
  }
}

function parseQuestion(msg) {
  let i = 12;
  const labels = [];
  while (i < msg.length && msg[i] !== 0) {
    const len = msg[i];
    labels.push(msg.subarray(i + 1, i + 1 + len).toString("latin1"));
    i += len + 1;
  }
  return { name: labels.join(".").toLowerCase(), qtype: msg.readUInt16BE(i + 1), end: i + 5 };
}

function build(msg, question, result) {
  const header = Buffer.alloc(12);
  msg.copy(header, 0, 0, 2);
  header.writeUInt16BE(0x8180 | result.rcode, 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(result.answers.length, 6);
  const parts = [header, msg.subarray(12, question.end)];
  for (const answer of result.answers) {
    const fixed = Buffer.alloc(12);
    fixed.writeUInt16BE(0xc00c, 0);
    fixed.writeUInt16BE(answer.type, 2);
    fixed.writeUInt16BE(1, 4);
    fixed.writeUInt32BE(0, 6); // TTL 0
    fixed.writeUInt16BE(answer.data.length, 10);
    parts.push(fixed, answer.data);
  }
  return Buffer.concat(parts);
}

function forward(msg) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket("udp4");
    const timer = setTimeout(() => {
      socket.close();
      resolve(null);
    }, 3000);
    socket.once("message", (reply) => {
      clearTimeout(timer);
      socket.close();
      resolve(reply);
    });
    socket.send(msg, 53, UPSTREAM, () => undefined);
  });
}

async function answer(msg) {
  if (msg.length < 17) return null;
  const question = parseQuestion(msg);
  queries.push({
    ts: new Date().toISOString(),
    name: question.name,
    type: TYPES[question.qtype] ?? String(question.qtype),
  });
  if (queries.length > 500) queries.shift();
  const result = scenario(question.name, question.qtype);
  if (result) {
    if (result.delayMs) await new Promise((r) => setTimeout(r, result.delayMs));
    return build(msg, question, result);
  }
  if (ONLINE) return forward(msg);
  return build(msg, question, { rcode: 5, answers: [] }); // REFUSED
}

const udp = dgram.createSocket("udp4");
udp.on("message", async (msg, rinfo) => {
  const reply = await answer(msg).catch(() => null);
  if (reply) udp.send(reply, rinfo.port, rinfo.address);
});
udp.bind(53, "0.0.0.0");

net
  .createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on("error", () => undefined);
    socket.on("data", async (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length < 2 || buf.length < 2 + buf.readUInt16BE(0)) return;
      const msg = buf.subarray(2, 2 + buf.readUInt16BE(0));
      const reply = await answer(msg).catch(() => null);
      if (!reply) return void socket.end();
      const len = Buffer.alloc(2);
      len.writeUInt16BE(reply.length);
      socket.end(Buffer.concat([len, reply]));
    });
  })
  .listen(53, "0.0.0.0");

http
  .createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET" && path === "/__health") return void res.end("{}");
    if (req.method === "GET" && path === "/__queries")
      return void res.end(JSON.stringify({ queries }));
    if (req.method === "POST" && path === "/__reset") {
      queries.length = 0;
      flipCount.clear();
      return void res.end(JSON.stringify({ ok: true }));
    }
    res.statusCode = 404;
    res.end("{}");
  })
  .listen(9000, "0.0.0.0");
console.log(JSON.stringify({ event: "listening", role: "dns", online: ONLINE }));
