import ipaddr from "ipaddr.js";

/**
 * Configuração do orchestrator (plano 5.3 / 7.4). Falha fechada: variável ausente, fora da faixa ou
 * proibida impede o processo de subir. Os erros citam só o NOME da variável, nunca o valor.
 */

export type DinoEnv = "development" | "test" | "production";

export interface OrchestratorConfig {
  readonly dinoEnv: DinoEnv;
  readonly supabaseUrl: string;
  /** service_role. Só existe neste processo. Nunca em log, erro nem evidência. */
  readonly supabaseSecretKey: string;
  readonly workerId: string;
  readonly browserWsEndpoint: string;
  readonly artifactsBucket: string;
  readonly pollIntervalMs: number;
  readonly leaseSeconds: number;
  readonly maxScanDurationMs: number;
  readonly navTimeoutMs: number;
  readonly maxRequestsPerScan: number;
  readonly logLevel: string;
  /** Arquivo `denials.jsonl` do egress-proxy (volume `egress-events`, montado só leitura). */
  readonly denialLogPath: string;
  /** Só em `DINO_ENV=test`: IPs exatos do laboratório que a checagem L2 aceita. */
  readonly testAllowIps: readonly string[];
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

type Env = Readonly<Record<string, string | undefined>>;

const DINO_ENVS: readonly string[] = ["development", "test", "production"];
const LOG_LEVELS = new Set(["fatal", "error", "warn", "info", "debug", "trace", "silent"]);
const WORKER_ID_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const BUCKET_RE = /^[a-z0-9][a-z0-9._-]{1,62}$/;

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === "") throw new ConfigError(`${name} é obrigatória`);
  return value.trim();
}

function intVar(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  if (!/^\d{1,10}$/.test(raw.trim())) throw new ConfigError(`${name} precisa ser um inteiro`);
  const value = Number(raw.trim());
  if (value < min || value > max)
    throw new ConfigError(`${name} precisa estar entre ${min} e ${max}`);
  return value;
}

/** IPs de laboratório nunca podem ser loopback, link-local, metadata, CGNAT, multicast ou "qualquer". */
function parseTestAllowIps(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const text = part.trim();
    if (text === "") continue;
    if (!ipaddr.isValid(text)) throw new ConfigError("ORCHESTRATOR_TEST_ALLOW_IPS tem IP inválido");
    const parsed = ipaddr.parse(text);
    const range = parsed.range();
    if (
      range === "loopback" ||
      range === "linkLocal" ||
      range === "unspecified" ||
      range === "multicast" ||
      range === "broadcast" ||
      range === "carrierGradeNat" ||
      range === "reserved" ||
      range === "ipv4Mapped"
    ) {
      throw new ConfigError(
        "ORCHESTRATOR_TEST_ALLOW_IPS tem IP que nenhum laboratório pode liberar",
      );
    }
    out.push(parsed.toString());
  }
  if (out.length === 0) throw new ConfigError("ORCHESTRATOR_TEST_ALLOW_IPS está vazia");
  return out;
}

export function loadConfig(env: Env): OrchestratorConfig {
  // A semana 1 não usa IA: uma chave da Anthropic aqui seria um erro de implantação.
  if (env["ANTHROPIC_API_KEY"] !== undefined) {
    throw new ConfigError("ANTHROPIC_API_KEY não pode existir no orchestrator na semana 1");
  }

  const dinoEnvRaw = env["DINO_ENV"] ?? "production";
  if (!DINO_ENVS.includes(dinoEnvRaw)) {
    throw new ConfigError("DINO_ENV precisa ser development, test ou production");
  }
  const dinoEnv = dinoEnvRaw as DinoEnv;

  const allowRaw = env["ORCHESTRATOR_TEST_ALLOW_IPS"];
  let testAllowIps: readonly string[] = [];
  if (allowRaw !== undefined) {
    if (dinoEnv !== "test") {
      throw new ConfigError("ORCHESTRATOR_TEST_ALLOW_IPS só é permitida com DINO_ENV=test");
    }
    testAllowIps = parseTestAllowIps(allowRaw);
  }

  const supabaseUrl = required(env, "SUPABASE_URL");
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new ConfigError("SUPABASE_URL não é uma URL válida");
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new ConfigError("SUPABASE_URL precisa ser http(s)");
  }
  if (parsedUrl.protocol === "http:" && dinoEnv === "production") {
    throw new ConfigError("SUPABASE_URL precisa ser https em produção");
  }

  const workerId = required(env, "WORKER_ID");
  if (!WORKER_ID_RE.test(workerId)) throw new ConfigError("WORKER_ID tem caracteres inválidos");

  const concurrency = intVar(env, "WORKER_CONCURRENCY", 1, 1, 64);
  if (concurrency !== 1) throw new ConfigError("WORKER_CONCURRENCY só pode ser 1 na semana 1");

  const wsEndpoint = required(env, "BROWSER_WS_ENDPOINT");
  let ws: URL;
  try {
    ws = new URL(wsEndpoint);
  } catch {
    throw new ConfigError("BROWSER_WS_ENDPOINT não é uma URL válida");
  }
  if (ws.protocol !== "ws:" && ws.protocol !== "wss:") {
    throw new ConfigError("BROWSER_WS_ENDPOINT precisa ser ws:// ou wss://");
  }

  const bucket = env["ARTIFACTS_BUCKET"]?.trim() || "scan-artifacts";
  if (!BUCKET_RE.test(bucket)) throw new ConfigError("ARTIFACTS_BUCKET é inválido");

  const logLevel = env["LOG_LEVEL"]?.trim() || "info";
  if (!LOG_LEVELS.has(logLevel)) throw new ConfigError("LOG_LEVEL é inválido");

  const leaseSeconds = intVar(env, "SCAN_LEASE_SECONDS", 90, 10, 900);
  const maxScanDurationMs = intVar(env, "SCAN_MAX_DURATION_MS", 120_000, 5_000, 900_000);
  // O teto global precisa caber na vida útil do worker: menor que as 3 tentativas de lease juntas não é exigido,
  // mas o teto não pode passar de 15 minutos (limite do lease).
  const navTimeoutMs = intVar(env, "NAV_TIMEOUT_MS", 30_000, 1_000, 120_000);
  if (navTimeoutMs >= maxScanDurationMs) {
    throw new ConfigError("NAV_TIMEOUT_MS precisa ser menor que SCAN_MAX_DURATION_MS");
  }

  return {
    dinoEnv,
    supabaseUrl: parsedUrl.toString().replace(/\/$/, ""),
    supabaseSecretKey: required(env, "SUPABASE_SECRET_KEY"),
    workerId,
    browserWsEndpoint: wsEndpoint,
    artifactsBucket: bucket,
    pollIntervalMs: intVar(env, "SCAN_POLL_INTERVAL_MS", 2_000, 100, 60_000),
    leaseSeconds,
    maxScanDurationMs,
    navTimeoutMs,
    maxRequestsPerScan: intVar(env, "MAX_REQUESTS_PER_SCAN", 300, 10, 5_000),
    logLevel,
    denialLogPath: env["EGRESS_DENIAL_LOG_PATH"]?.trim() || "/egress-events/denials.jsonl",
    testAllowIps,
  };
}
