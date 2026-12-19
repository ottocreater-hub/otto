/**
 * Configuração do egress-proxy, lida só do ambiente. Falha fechada: qualquer valor estranho impede o início.
 * Nenhum segredo passa por aqui (e nada disto é impresso além de nomes de variáveis e números).
 */
import { parseAllowCidrs, type Cidr } from "./cidr";

export type DinoEnv = "development" | "test" | "production";

export interface ProxyConfig {
  listenHost: string;
  listenPort: number;
  /** Portas de destino aceitas: 443 (túnel CONNECT) e 80 (HTTP absoluto). */
  allowedPorts: ReadonlySet<number>;
  maxConnections: number;
  connectTimeoutMs: number;
  idleTimeoutMs: number;
  maxBytesPerConnection: number;
  dnsTimeoutMs: number;
  maxHeaderBytes: number;
  denialLogPath: string;
  /** Passou disso, o registro vira `<arquivo>.1` e recomeça (guarda no máximo 2x este valor). */
  denialLogMaxBytes: number;
  dinoEnv: DinoEnv;
  /** Só preenchido em `DINO_ENV=test`. */
  allowCidrs: readonly Cidr[];
}

export type ConfigResult = { ok: true; config: ProxyConfig } | { ok: false; error: string };

type Env = Readonly<Record<string, string | undefined>>;

const DINO_ENVS: readonly string[] = ["development", "test", "production"];

function intVar(
  env: Env,
  name: string,
  fallback: number,
  min: number,
  max: number,
): { ok: true; value: number } | { ok: false; error: string } {
  const raw = env[name];
  if (raw === undefined || raw === "") return { ok: true, value: fallback };
  if (!/^\d{1,10}$/.test(raw)) return { ok: false, error: `${name} precisa ser um inteiro` };
  const value = Number(raw);
  if (value < min || value > max) {
    return { ok: false, error: `${name} fora do intervalo ${min}..${max}` };
  }
  return { ok: true, value };
}

function parsePorts(
  raw: string | undefined,
): { ok: true; ports: Set<number> } | { ok: false; error: string } {
  const text = raw === undefined || raw === "" ? "80,443" : raw;
  const ports = new Set<number>();
  for (const part of text.split(",")) {
    const trimmed = part.trim();
    if (trimmed !== "80" && trimmed !== "443") {
      return { ok: false, error: "EGRESS_ALLOWED_PORTS só aceita 80 e/ou 443" };
    }
    ports.add(Number(trimmed));
  }
  return { ok: true, ports };
}

export function loadConfig(env: Env): ConfigResult {
  const dinoEnvRaw = env["DINO_ENV"] ?? "production";
  if (!DINO_ENVS.includes(dinoEnvRaw)) {
    return { ok: false, error: "DINO_ENV precisa ser development, test ou production" };
  }
  const dinoEnv = dinoEnvRaw as DinoEnv;

  // A variável do laboratório existir (mesmo vazia) fora de `test` é erro de configuração: não sobe.
  const cidrRaw = env["EGRESS_TEST_ALLOW_CIDR"];
  let allowCidrs: readonly Cidr[] = [];
  if (cidrRaw !== undefined) {
    if (dinoEnv !== "test") {
      return { ok: false, error: "EGRESS_TEST_ALLOW_CIDR só é permitido com DINO_ENV=test" };
    }
    const parsed = parseAllowCidrs(cidrRaw);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    allowCidrs = parsed.cidrs;
  }

  const ports = parsePorts(env["EGRESS_ALLOWED_PORTS"]);
  if (!ports.ok) return ports;

  const listenPort = intVar(env, "EGRESS_LISTEN_PORT", 3128, 1, 65535);
  if (!listenPort.ok) return listenPort;
  const maxConnections = intVar(env, "EGRESS_MAX_CONN", 64, 1, 10000);
  if (!maxConnections.ok) return maxConnections;
  const connectTimeoutMs = intVar(env, "EGRESS_CONNECT_TIMEOUT_MS", 5000, 100, 60000);
  if (!connectTimeoutMs.ok) return connectTimeoutMs;
  const idleTimeoutMs = intVar(env, "EGRESS_IDLE_TIMEOUT_MS", 30000, 100, 600000);
  if (!idleTimeoutMs.ok) return idleTimeoutMs;
  const maxBytes = intVar(env, "EGRESS_MAX_BYTES", 104857600, 1024, 4294967295);
  if (!maxBytes.ok) return maxBytes;
  const dnsTimeoutMs = intVar(env, "EGRESS_DNS_TIMEOUT_MS", 3000, 100, 30000);
  if (!dnsTimeoutMs.ok) return dnsTimeoutMs;
  const maxHeaderBytes = intVar(env, "EGRESS_MAX_HEADER_BYTES", 65536, 1024, 1048576);
  if (!maxHeaderBytes.ok) return maxHeaderBytes;

  const denialLogMaxBytes = intVar(env, "EGRESS_DENIAL_LOG_MAX_BYTES", 5242880, 4096, 1073741824);
  if (!denialLogMaxBytes.ok) return denialLogMaxBytes;

  const listenHost =
    env["EGRESS_LISTEN_HOST"] === undefined || env["EGRESS_LISTEN_HOST"] === ""
      ? "0.0.0.0"
      : env["EGRESS_LISTEN_HOST"];

  return {
    ok: true,
    config: {
      listenHost,
      listenPort: listenPort.value,
      allowedPorts: ports.ports,
      maxConnections: maxConnections.value,
      connectTimeoutMs: connectTimeoutMs.value,
      idleTimeoutMs: idleTimeoutMs.value,
      maxBytesPerConnection: maxBytes.value,
      dnsTimeoutMs: dnsTimeoutMs.value,
      maxHeaderBytes: maxHeaderBytes.value,
      denialLogPath: env["EGRESS_DENIAL_LOG"] || "/var/egress-events/denials.jsonl",
      denialLogMaxBytes: denialLogMaxBytes.value,
      dinoEnv,
      allowCidrs,
    },
  };
}
