#!/usr/bin/env node
// Provedor FALSO de Google e GitHub, só para o laboratório local (ver README.md desta pasta).
// Nunca é publicado: fica fora de apps/, está no .vercelignore e nenhum código do produto o importa.
// Travas: recusa rodar em produção, só escuta no próprio computador, só devolve para um Auth local e só
// aceita e-mails de teste.
//
// Uso (quem sobe é o lab.mjs): node tools/social-lab/provider.mjs [--port=9955] [--certs=<pasta>]
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const LAB_CLIENT_ID = "otto-lab-client";
export const LAB_CLIENT_SECRET = "otto-lab-not-a-secret";
export const DEFAULT_PORT = 9955;
const CODE_TTL_MS = 10 * 60 * 1000;
const GOOGLE_HOST = "accounts.google.com";
const GOOGLE_ISSUER = `https://${GOOGLE_HOST}`;

export function assertLabEnvironment(env) {
  if (env.NODE_ENV === "production" || env.VERCEL || env.VERCEL_ENV) {
    throw new Error("Provedor falso: recusado em produção ou na Vercel. É só para teste local.");
  }
}

/** Só devolve a pessoa para um Auth que roda neste computador. */
export function isLoopbackCallback(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      url.pathname === "/auth/v1/callback"
    );
  } catch {
    return false;
  }
}

/** `@example.test` (e subdomínios), ou Gmail inventado começando por `otto-teste`. */
export function isTestEmail(value) {
  const email = String(value).toLowerCase();
  return (
    /^[a-z0-9._+-]+@([a-z0-9-]+\.)*example\.test$/.test(email) ||
    /^otto-teste[a-z0-9._+-]*@(gmail|googlemail)\.com$/.test(email)
  );
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const base64url = (value) => Buffer.from(value).toString("base64url");

/** Mesmo e-mail, mesma conta no provedor, a não ser que a pessoa informe outro número. */
const accountNumber = (email) =>
  Number.parseInt(crypto.createHash("sha256").update(email).digest("hex").slice(0, 7), 16) + 1;

function readPerson(provider, form) {
  const email = (form.get("email") ?? "").trim().toLowerCase();
  const second = (form.get("second_email") ?? "").trim().toLowerCase();
  const hd = provider === "google" ? (form.get("hd") ?? "").trim().toLowerCase() : "";
  const number = (form.get("account") ?? "").trim();

  if (!isTestEmail(email) || (second && !isTestEmail(second))) {
    return { error: "Use um e-mail @example.test ou um Gmail inventado começando por otto-teste." };
  }
  if (hd && !/^([a-z0-9-]+\.)*example\.test$/.test(hd)) {
    return { error: "O domínio da empresa precisa terminar em example.test." };
  }
  if (number && !/^[1-9][0-9]{0,8}$/.test(number)) {
    return { error: "O número da conta tem de 1 a 9 algarismos." };
  }
  return {
    email,
    verified: form.get("verified") === "on",
    hd,
    second: provider === "github" ? second : "",
    secondVerified: form.get("second_verified") === "on",
    name: (form.get("name") ?? "").trim() || "Pessoa de Teste",
    id: number ? Number(number) : accountNumber(email),
  };
}

function page(provider, action, params, message) {
  const label = provider === "google" ? "Google" : "GitHub";
  const hidden = ["client_id", "redirect_uri", "state", "nonce", "scope", "prompt"]
    .map(
      (name) =>
        `<input type="hidden" name="${name}" value="${escapeHtml(params.get(name) ?? "")}">`,
    )
    .join("");
  const value = (name, fallback = "") => escapeHtml(params.get(name) ?? fallback);
  const extra =
    provider === "google"
      ? `<label>Conta de empresa (domínio, opcional)<input name="hd" value="${value("hd")}" placeholder="empresa.example.test"></label>`
      : `<label>Segundo e-mail, não principal (opcional)<input name="second_email" value="${value("second_email")}"></label>
<label class="check"><input type="checkbox" name="second_verified" checked> Segundo e-mail verificado</label>`;

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${label} FALSO (teste)</title>
<style>body{font:16px system-ui,sans-serif;max-width:26rem;margin:2rem auto;padding:0 1rem}
.warn{background:#fde68a;color:#111;padding:.75rem;border-radius:.5rem}label{display:block;margin:.75rem 0}
input:not([type]),input[type=email]{display:block;width:100%;box-sizing:border-box;padding:.5rem}
button{display:block;width:100%;padding:.6rem;margin:.4rem 0;cursor:pointer}small{color:#555}
.error{color:#b91c1c}</style></head><body>
<p class="warn"><strong>${label} FALSO.</strong> Só para teste local. Não digite dado real.</p>
${message ? `<p class="error">${escapeHtml(message)}</p>` : ""}
<form method="post" action="${action}">${hidden}
<label>E-mail<input type="email" name="email" value="${value("email")}" placeholder="pessoa@example.test" autofocus></label>
<label class="check"><input type="checkbox" name="verified" checked> E-mail verificado</label>
<label>Nome<input name="name" value="${value("name")}" placeholder="Pessoa de Teste"></label>
${extra}
<label>Número da conta no ${label} (vazio: o mesmo para o mesmo e-mail)<input name="account" inputmode="numeric" value="${value("account")}"></label>
<button name="outcome" value="ok">Entrar</button>
<button name="outcome" value="cancel">Cancelar</button>
<button name="outcome" value="error">Falhar: ${label} devolve erro</button>
<button name="outcome" value="fail-token">Falhar: na troca do código</button>
<button name="outcome" value="fail-profile">Falhar: ao ler o perfil</button>
</form>
<p><small>O site pediu: permissões "${value("scope")}"; escolha de conta: ${value("prompt") || "não pediu"}.</small></p>
</body></html>`;
}

async function readForm(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 20_000) throw new Error("body too large");
  }
  return new URLSearchParams(body);
}

/**
 * `certs` = { key, cert } do accounts.google.com do laboratório. Sem eles só o GitHub funciona.
 * O Auth chega ao GitHub e ao Google usando este servidor como proxy (HTTP_PROXY/HTTPS_PROXY); o proxy
 * não repassa nada para a internet.
 */
export function createFakeProvider({ certs, env = process.env, now = Date.now } = {}) {
  assertLabEnvironment(env);

  const codes = new Map();
  const tokens = new Map();
  const signing = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const foreign = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const keyId = crypto.randomUUID();
  const servers = [];
  let port = DEFAULT_PORT;

  const send = (response, status, body, type = "application/json") => {
    response.writeHead(status, { "content-type": type, "cache-control": "no-store" });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const html = (response, status, body) => send(response, status, body, "text/html; charset=utf-8");

  async function authorize(provider, request, response, url) {
    const params = request.method === "POST" ? await readForm(request) : url.searchParams;
    const redirectUri = params.get("redirect_uri") ?? "";
    if (params.get("client_id") !== LAB_CLIENT_ID || !isLoopbackCallback(redirectUri)) {
      return send(response, 400, "Pedido recusado: não veio do laboratório local.", "text/plain");
    }
    if (request.method !== "POST") return html(response, 200, page(provider, url.pathname, params));

    const outcome = params.get("outcome") ?? "ok";
    const back = new URL(redirectUri);
    back.searchParams.set("state", params.get("state") ?? "");
    const redirect = () => {
      response.writeHead(302, { location: back.href, "cache-control": "no-store" });
      response.end();
    };
    if (outcome === "cancel" || outcome === "error") {
      back.searchParams.set("error", outcome === "cancel" ? "access_denied" : "server_error");
      back.searchParams.set("error_description", `fake_provider_${outcome}`);
      return redirect();
    }

    const person = readPerson(provider, params);
    if (person.error)
      return html(response, 400, page(provider, url.pathname, params, person.error));
    const code = crypto.randomUUID();
    codes.set(code, {
      provider,
      person,
      redirectUri,
      nonce: params.get("nonce") ?? "",
      failure: outcome.startsWith("fail-") ? outcome.slice("fail-".length) : "",
      expires: now() + CODE_TTL_MS,
    });
    back.searchParams.set("code", code);
    return redirect();
  }

  async function exchange(provider, request, response) {
    const form = await readForm(request);
    const code = form.get("code") ?? "";
    const grant = codes.get(code);
    if (!grant || grant.provider !== provider || grant.expires < now()) {
      return send(response, 400, { error: "invalid_grant" });
    }
    // Falha continua falhando se o Auth tentar de novo com outro jeito de mandar a senha do aplicativo.
    if (grant.failure === "token") return send(response, 400, { error: "server_error" });
    codes.delete(code);
    const accessToken = crypto.randomUUID();
    tokens.set(accessToken, grant);
    const body = { access_token: accessToken, token_type: "bearer", expires_in: 3600 };
    if (provider === "google") body.id_token = idToken(grant);
    return send(response, 200, body);
  }

  function idToken({ person, nonce, failure }) {
    const issuedAt = Math.floor(now() / 1000);
    const claims = {
      iss: GOOGLE_ISSUER,
      aud: LAB_CLIENT_ID,
      sub: String(person.id),
      email: person.email,
      email_verified: person.verified,
      name: person.name,
      iat: issuedAt,
      exp: issuedAt + 3600,
      ...(person.hd ? { hd: person.hd } : {}),
      ...(nonce ? { nonce } : {}),
    };
    const head = base64url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: keyId }));
    const unsigned = `${head}.${base64url(JSON.stringify(claims))}`;
    const key = failure === "profile" ? foreign.privateKey : signing.privateKey;
    return `${unsigned}.${base64url(crypto.sign("RSA-SHA256", Buffer.from(unsigned), key))}`;
  }

  function githubApi(request, response, path) {
    const grant = tokens.get((request.headers.authorization ?? "").split(" ")[1]);
    if (!grant) return send(response, 401, { message: "Bad credentials" });
    if (grant.failure === "profile") return send(response, 500, { message: "fake failure" });
    const { person } = grant;
    if (path === "/api/v3/user") {
      return send(response, 200, { id: person.id, login: `teste${person.id}`, name: person.name });
    }
    const emails = [{ email: person.email, primary: true, verified: person.verified }];
    if (person.second) {
      emails.push({ email: person.second, primary: false, verified: person.secondVerified });
    }
    return send(response, 200, emails);
  }

  /** Pedidos do navegador e do GitHub (direto ou pelo proxy). */
  async function handle(request, response) {
    const url = new URL(request.url, `http://localhost:${port}`);
    const absolute = /^http:\/\//i.test(request.url);
    if (absolute && url.host !== `github.localhost:${port}`) {
      return send(response, 403, { error: "o laboratório não sai para a internet" });
    }
    const path = url.pathname;
    if (path === "/health") return send(response, 200, { fake: true });
    if (path === "/login/oauth/authorize") return authorize("github", request, response, url);
    if (path === "/google/authorize") return authorize("google", request, response, url);
    if (path === "/login/oauth/access_token" && request.method === "POST") {
      return exchange("github", request, response);
    }
    if (path === "/api/v3/user" || path === "/api/v3/user/emails") {
      return githubApi(request, response, path);
    }
    return send(response, 404, { error: "not_found" });
  }

  /** Pedidos do Auth ao "accounts.google.com" (HTTPS, dentro do CONNECT). */
  async function handleGoogle(request, response) {
    const path = new URL(request.url, GOOGLE_ISSUER).pathname;
    if (path === "/.well-known/openid-configuration") {
      return send(response, 200, {
        issuer: GOOGLE_ISSUER,
        authorization_endpoint: `http://localhost:${port}/google/authorize`,
        token_endpoint: `${GOOGLE_ISSUER}/otto-lab/token`,
        jwks_uri: `${GOOGLE_ISSUER}/otto-lab/jwks`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
      });
    }
    if (path === "/otto-lab/jwks") {
      const jwk = signing.publicKey.export({ format: "jwk" });
      return send(response, 200, { keys: [{ ...jwk, kid: keyId, alg: "RS256", use: "sig" }] });
    }
    if (path === "/otto-lab/token" && request.method === "POST") {
      return exchange("google", request, response);
    }
    return send(response, 404, { error: "not_found" });
  }

  const guard = (handler) => (request, response) => {
    handler(request, response).catch(() => {
      if (!response.headersSent) send(response, 500, { error: "fake_provider" });
      else response.end();
    });
  };

  const tlsServer = certs ? https.createServer(certs, guard(handleGoogle)) : null;

  function tunnel(request, socket, head) {
    socket.on("error", () => socket.destroy());
    if (!tlsServer || request.url !== `${GOOGLE_HOST}:443`) {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length) socket.unshift(head);
    tlsServer.emit("connection", socket);
  }

  return {
    /** Escuta só no próprio computador (IPv4 e IPv6, porque `*.localhost` pode virar `::1`). */
    async listen(wanted = DEFAULT_PORT) {
      for (const host of ["127.0.0.1", "::1"]) {
        const server = http.createServer(guard(handle));
        server.on("connect", tunnel);
        await new Promise((resolve, reject) => {
          server.once("error", reject);
          server.listen(servers.length ? port : wanted, host, resolve);
        });
        port = server.address().port;
        servers.push(server);
      }
      return port;
    },
    async close() {
      await Promise.all(
        servers.splice(0).map((server) => {
          server.closeAllConnections();
          return new Promise((resolve) => server.close(resolve));
        }),
      );
    },
  };
}

async function main() {
  const option = (name) =>
    process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const dir = option("certs");
  const certs = dir
    ? { key: readFileSync(join(dir, "leaf.key")), cert: readFileSync(join(dir, "leaf.pem")) }
    : undefined;
  const provider = createFakeProvider({ certs });
  const port = await provider.listen(Number(option("port") ?? DEFAULT_PORT));
  console.log(`Provedor falso no ar em http://localhost:${port} (só teste local).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
