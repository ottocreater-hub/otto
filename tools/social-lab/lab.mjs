#!/usr/bin/env node
// Laboratório isolado de entrada com Google e GitHub: um segundo Supabase local (projeto, portas e banco
// próprios) ligado ao provedor falso. Não toca no Supabase da equipe nem em produção.
//
//   node tools/social-lab/lab.mjs up [--confirm-email]
//   node tools/social-lab/lab.mjs app
//   node tools/social-lab/lab.mjs down
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pickPublicStatus } from "../../scripts/env-local.mjs";
import {
  assertLabEnvironment,
  DEFAULT_PORT,
  LAB_CLIENT_ID,
  LAB_CLIENT_SECRET,
} from "./provider.mjs";

export const PROJECT = "otto-lab-social";
export const PORTS = {
  api: 56321,
  db: 56322,
  shadow: 56320,
  mail: 56324,
  inspector: 56383,
  provider: DEFAULT_PORT,
  app: 3107,
};
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WORK = `/tmp/${PROJECT}`;
const API_URL = `http://127.0.0.1:${PORTS.api}`;
const APP_URL = `http://localhost:${PORTS.app}`;
const AUTH_CONTAINER = `supabase_auth_${PROJECT}`;
const DB_CONTAINER = `supabase_db_${PROJECT}`;
const SKIPPED = "studio,postgres-meta,imgproxy,logflare,vector,realtime,supavisor";

/** config.jsonc → objeto: tira comentários e vírgulas sobrando sem mexer no que está entre aspas. */
export function parseJsonc(text) {
  const clean = text
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? "")
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string) => string ?? "");
  return JSON.parse(clean);
}

/** A configuração do repositório, com projeto e portas próprios e os dois provedores falsos ligados. */
export function buildLabConfig(configText, { confirmEmail = false } = {}) {
  const config = parseJsonc(configText);
  config.project_id = PROJECT;
  config.api.port = PORTS.api;
  config.db.port = PORTS.db;
  config.db.shadow_port = PORTS.shadow;
  config.studio.enabled = false;
  config.local_smtp.port = PORTS.mail;
  config.edge_runtime = { ...config.edge_runtime, enabled: true, inspector_port: PORTS.inspector };

  const { auth } = config;
  auth.site_url = APP_URL;
  auth.additional_redirect_urls = [APP_URL, `http://127.0.0.1:${PORTS.app}`].map(
    (origin) => `${origin}/auth/callback`,
  );
  // Produção hoje não confirma e-mail; `--confirm-email` liga para o teste que precisa.
  auth.email.enable_confirmations = confirmEmail;
  auth.rate_limit.sign_in_sign_ups = 1000;
  auth.rate_limit.token_verifications = 1000;

  const provider = {
    enabled: true,
    client_id: LAB_CLIENT_ID,
    secret: LAB_CLIENT_SECRET,
    redirect_uri: `${API_URL}/auth/v1/callback`,
    skip_nonce_check: false,
  };
  auth.external = {
    ...auth.external,
    google: { ...provider },
    github: { ...provider, url: `http://github.localhost:${PORTS.provider}` },
  };
  return config;
}

function run(command, args, { input, env, allowFailure = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    input,
    env: { ...process.env, ...env },
  });
  if (result.status !== 0 && !allowFailure) {
    // A saída do CLI pode trazer chaves locais: elas não vão para o terminal nem para log.
    const output = `${result.stderr ?? ""}${result.error?.message ?? ""}`
      .replace(/(eyJ|sb_)[A-Za-z0-9._-]+/g, "<chave>")
      .slice(-2000);
    throw new Error(`Falhou: ${basename(command)} ${args[0]} ${args[1] ?? ""}\n${output}`);
  }
  return result;
}

function dockerPath() {
  const desktop = join(homedir(), ".docker", "bin", "docker");
  return existsSync(desktop) ? desktop : "docker";
}

const docker = (args, options) => run(dockerPath(), args, options);
// O CLI do Supabase também chama o `docker` pelo PATH.
const supabase = (args, options = {}) =>
  run(join(ROOT, "node_modules", ".bin", "supabase"), args, {
    ...options,
    env: { PATH: `${process.env.PATH}:${join(homedir(), ".docker", "bin")}` },
  });

export function psql(sql) {
  return docker(
    ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"],
    { input: sql },
  ).stdout.trim();
}

const portIsFree = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(true));
  });

/** Autoridade descartável que só o Auth do laboratório conhece. A chave dela é apagada na hora. */
function makeCertificates(dir) {
  mkdirSync(dir, { recursive: true });
  const at = (name) => join(dir, name);
  const openssl = (args) => run("openssl", args);
  openssl([
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "7",
    "-subj",
    "/CN=Otto lab CA",
    "-keyout",
    at("ca.key"),
    "-out",
    at("ca.pem"),
  ]);
  openssl([
    "req",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-subj",
    "/CN=accounts.google.com",
    "-keyout",
    at("leaf.key"),
    "-out",
    at("leaf.csr"),
  ]);
  writeFileSync(at("leaf.ext"), "subjectAltName=DNS:accounts.google.com\n");
  openssl([
    "x509",
    "-req",
    "-days",
    "7",
    "-in",
    at("leaf.csr"),
    "-CA",
    at("ca.pem"),
    "-CAkey",
    at("ca.key"),
    "-CAcreateserial",
    "-extfile",
    at("leaf.ext"),
    "-out",
    at("leaf.pem"),
  ]);
  rmSync(at("ca.key"));
  chmodSync(at("ca.pem"), 0o644);
}

async function startProvider() {
  const log = openSync(join(WORK, "provider.log"), "a");
  const child = spawn(
    process.execPath,
    [
      join(ROOT, "tools", "social-lab", "provider.mjs"),
      `--port=${PORTS.provider}`,
      `--certs=${join(WORK, "certs")}`,
    ],
    { detached: true, stdio: ["ignore", log, log] },
  );
  child.unref();
  writeFileSync(join(WORK, "provider.pid"), String(child.pid));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (!(await portIsFree(PORTS.provider))) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`O provedor falso não subiu; veja ${join(WORK, "provider.log")}.`);
}

function stopProvider() {
  const file = join(WORK, "provider.pid");
  if (!existsSync(file)) return;
  const pid = Number(readFileSync(file, "utf8"));
  const command = run("ps", ["-o", "command=", "-p", String(pid)], { allowFailure: true }).stdout;
  // Só encerra se o número ainda for do nosso provedor.
  if (command.includes("social-lab/provider.mjs")) process.kill(pid);
}

/**
 * O CLI não deixa acrescentar variáveis ao Auth. Recria só o contêiner do laboratório com o mesmo que ele
 * tinha, mais o caminho até o provedor falso (proxy) e a autoridade descartável.
 */
function reconnectAuth() {
  const [info] = JSON.parse(docker(["inspect", AUTH_CONTAINER]).stdout);
  const [network, settings] = Object.entries(info.NetworkSettings.Networks)[0];
  const proxy = `http://host.docker.internal:${PORTS.provider}`;
  const env = Object.fromEntries(
    info.Config.Env.map((line) => [
      line.slice(0, line.indexOf("=")),
      line.slice(line.indexOf("=") + 1),
    ]),
  );
  Object.assign(env, {
    HTTP_PROXY: proxy,
    HTTPS_PROXY: proxy,
    // Sem "localhost" aqui: isso tiraria também o github.localhost do proxy.
    NO_PROXY: ["db", "kong", "inbucket"].map((name) => `supabase_${name}_${PROJECT}`).join(","),
    SSL_CERT_FILE: "/etc/otto-lab-ca.pem",
  });

  const args = ["create", "--name", AUTH_CONTAINER, "--network", network];
  for (const alias of settings.Aliases ?? []) {
    if (!info.Id.startsWith(alias)) args.push("--network-alias", alias);
  }
  args.push("--restart", info.HostConfig.RestartPolicy.Name || "no");
  for (const [key, value] of Object.entries(info.Config.Labels)) {
    args.push("--label", `${key}=${value}`);
  }
  // Só os nomes vão na linha de comando; os valores vão pelo ambiente.
  for (const name of Object.keys(env)) args.push("-e", name);
  const health = info.Config.Healthcheck;
  if (health?.Test?.length > 1) {
    args.push(
      "--health-cmd",
      health.Test.slice(1).join(" "),
      "--health-interval",
      `${health.Interval / 1e6}ms`,
      "--health-timeout",
      `${health.Timeout / 1e6}ms`,
      "--health-retries",
      String(health.Retries),
    );
  }
  args.push(info.Config.Image, ...(info.Config.Cmd ?? []));

  docker(["rm", "-f", AUTH_CONTAINER]);
  docker(args, { env });
  docker(["cp", join(WORK, "certs", "ca.pem"), `${AUTH_CONTAINER}:/etc/otto-lab-ca.pem`]);
  docker(["start", AUTH_CONTAINER]);
}

async function waitForAuth() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const state = docker(["inspect", "-f", "{{.State.Health.Status}}", AUTH_CONTAINER], {
      allowFailure: true,
    }).stdout.trim();
    if (state === "healthy") return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`O Auth do laboratório não ficou pronto: docker logs ${AUTH_CONTAINER}`);
}

async function up(confirmEmail) {
  if (existsSync(WORK)) throw new Error(`O laboratório já existe (${WORK}). Rode "down" antes.`);
  for (const port of [PORTS.api, PORTS.db, PORTS.mail, PORTS.provider]) {
    if (!(await portIsFree(port)))
      throw new Error(`A porta ${port} está ocupada por outro programa.`);
  }

  mkdirSync(WORK, { mode: 0o700 });
  cpSync(join(ROOT, "supabase"), join(WORK, "supabase"), {
    recursive: true,
    filter: (source) => !/^(\.temp|\.branches|\.env.*)$/.test(basename(source)),
  });
  const configFile = join(WORK, "supabase", "config.jsonc");
  const config = buildLabConfig(readFileSync(configFile, "utf8"), { confirmEmail });
  writeFileSync(configFile, JSON.stringify(config, null, 2));

  makeCertificates(join(WORK, "certs"));
  await startProvider();
  console.log("Subindo o Supabase do laboratório (1 a 2 minutos)...");
  supabase(["start", "--workdir", WORK, "-x", SKIPPED]);
  reconnectAuth();
  await waitForAuth();
  // Beta fechado: além de example.test (do seed), os domínios que o teste de Google e GitHub usa.
  psql(`insert into public.beta_allowlist (domain, note) values
    ('gmail.com', 'laboratório: só endereços otto-teste inventados'),
    ('googlemail.com', 'laboratório'), ('empresa.example.test', 'laboratório')
    on conflict (domain) do nothing;`);

  console.log(
    [
      "Pronto.",
      `  API:            ${API_URL}`,
      `  E-mails:        http://127.0.0.1:${PORTS.mail}`,
      `  Provedor falso: http://localhost:${PORTS.provider}`,
      `  Banco:          docker exec -it ${DB_CONTAINER} psql -U postgres`,
      `Agora: node tools/social-lab/lab.mjs app  (site em ${APP_URL})`,
    ].join("\n"),
  );
}

export function labStatus() {
  const picked = pickPublicStatus(supabase(["status", "-o", "env", "--workdir", WORK]).stdout);
  if (!picked) throw new Error('O laboratório não está no ar. Rode "up".');
  return picked;
}

async function app() {
  if (!existsSync(WORK)) throw new Error('O laboratório não está no ar. Rode "up".');
  if (!(await portIsFree(PORTS.app))) throw new Error(`A porta ${PORTS.app} está ocupada.`);
  const { url, publishable } = labStatus();
  // As variáveis do processo valem mais que um apps/studio/.env.local que aponte para outro banco.
  const child = spawn("pnpm", ["exec", "next", "dev", "-p", String(PORTS.app)], {
    cwd: join(ROOT, "apps", "studio"),
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
      NEXT_PUBLIC_SITE_URL: APP_URL,
    },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

function down() {
  // `--project-id` limita a parada a este laboratório.
  supabase(["stop", "--project-id", PROJECT, "--no-backup"]);
  stopProvider();
  rmSync(WORK, { recursive: true, force: true });
  console.log("Laboratório apagado (contêineres, banco e arquivos dele).");
}

async function main() {
  assertLabEnvironment(process.env);
  const [command] = process.argv.slice(2);
  if (command === "up") await up(process.argv.includes("--confirm-email"));
  else if (command === "app") await app();
  else if (command === "down") down();
  else throw new Error("Use: node tools/social-lab/lab.mjs up [--confirm-email] | app | down");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
