import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

/**
 * Configuração do browser-server (plano 5.3 / 7.4-3). Falha fechada: qualquer valor ausente ou perigoso
 * impede o processo de subir. Os erros citam só o NOME da variável, nunca o valor (BROWSER_WS_PATH é segredo).
 */

export interface BrowserServerConfig {
  /** IP do container na rede `control`. Nunca `0.0.0.0`, `::`, loopback nem hostname. */
  readonly bindHost: string;
  readonly port: number;
  /** Segredo compartilhado só com o orchestrator. Não registrar em log. */
  readonly wsPath: string;
  /** `http://<ip>:<porta>` do egress-proxy (IP literal: o browser não faz DNS). */
  readonly proxyUrl: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/** 43 caracteres base64url = 32 bytes. O teto evita URLs absurdas. */
const WS_PATH_RE = /^[A-Za-z0-9_-]{43,128}$/;

/** Nomes de variáveis que nunca podem existir no ambiente do browser (plano 7.4 D-4). */
const SECRET_ENV_NAME_RE = /(KEY|SECRET|TOKEN|PASSWORD|PASSWD|SUPABASE|CREDENTIAL)/i;

type Env = Readonly<Record<string, string | undefined>>;

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value.trim() === "") {
    throw new ConfigError(`${name} é obrigatória`);
  }
  return value.trim();
}

function parseIp(value: string, name: string): ipaddr.IPv4 | ipaddr.IPv6 {
  const unbracketed = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
  if (isIP(unbracketed) === 0 || !ipaddr.isValid(unbracketed)) {
    throw new ConfigError(`${name} precisa ser um IP literal`);
  }
  let parsed = ipaddr.parse(unbracketed);
  if (parsed.kind() === "ipv6" && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) {
    parsed = (parsed as ipaddr.IPv6).toIPv4Address();
  }
  return parsed;
}

function isUnusableBind(ip: ipaddr.IPv4 | ipaddr.IPv6): boolean {
  const range = ip.range();
  return (
    range === "unspecified" ||
    range === "loopback" ||
    range === "multicast" ||
    range === "broadcast"
  );
}

export function loadConfig(env: Env): BrowserServerConfig {
  const bindRaw = required(env, "BROWSER_BIND_HOST");
  const bind = parseIp(bindRaw, "BROWSER_BIND_HOST");
  if (isUnusableBind(bind)) {
    throw new ConfigError(
      "BROWSER_BIND_HOST não pode ser 0.0.0.0, ::, loopback nem multicast: use o IP do container na rede control",
    );
  }
  const controlCidr = env["BROWSER_CONTROL_CIDR"]?.trim();
  if (controlCidr) {
    let parsedCidr: [ipaddr.IPv4 | ipaddr.IPv6, number];
    try {
      parsedCidr = ipaddr.parseCIDR(controlCidr);
    } catch {
      throw new ConfigError("BROWSER_CONTROL_CIDR inválida");
    }
    if (bind.kind() !== parsedCidr[0].kind() || !bind.match(parsedCidr)) {
      throw new ConfigError("BROWSER_BIND_HOST fora de BROWSER_CONTROL_CIDR");
    }
  }

  const portRaw = required(env, "BROWSER_SERVER_PORT");
  const port = /^\d{1,5}$/.test(portRaw) ? Number(portRaw) : Number.NaN;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new ConfigError("BROWSER_SERVER_PORT precisa estar entre 1024 e 65535");
  }

  const wsPath = required(env, "BROWSER_WS_PATH");
  if (!WS_PATH_RE.test(wsPath)) {
    throw new ConfigError(
      "BROWSER_WS_PATH precisa ter ao menos 32 bytes aleatórios (43+ caracteres base64url/hex)",
    );
  }

  const proxyRaw = required(env, "EGRESS_PROXY_URL");
  let proxy: URL;
  try {
    proxy = new URL(proxyRaw);
  } catch {
    throw new ConfigError("EGRESS_PROXY_URL inválida");
  }
  if (proxy.protocol !== "http:") throw new ConfigError("EGRESS_PROXY_URL precisa usar http://");
  if (proxy.username !== "" || proxy.password !== "") {
    throw new ConfigError("EGRESS_PROXY_URL não pode ter credenciais");
  }
  if (proxy.pathname !== "/" || proxy.search !== "" || proxy.hash !== "") {
    throw new ConfigError("EGRESS_PROXY_URL precisa ser só http://<ip>:<porta>");
  }
  const proxyIp = parseIp(proxy.hostname, "EGRESS_PROXY_URL");
  if (isUnusableBind(proxyIp)) {
    throw new ConfigError(
      "EGRESS_PROXY_URL não pode apontar para loopback nem para endereço não roteável",
    );
  }
  if (proxy.port === "") throw new ConfigError("EGRESS_PROXY_URL precisa de porta explícita");

  return { bindHost: bind.toString(), port, wsPath, proxyUrl: `http://${proxy.host}` };
}

/** O ambiente do browser não pode carregar nenhuma variável com cara de segredo. */
export function assertNoSecretEnv(env: Env): void {
  const offenders = Object.keys(env).filter((name) => SECRET_ENV_NAME_RE.test(name));
  if (offenders.length > 0) {
    throw new ConfigError(
      `variáveis proibidas no ambiente do browser: ${offenders.sort().join(", ")}`,
    );
  }
}

/** Confere que o IP de bind existe de fato numa interface local (evita bind em lugar inesperado). */
export function assertLocalAddress(
  bindHost: string,
  interfaces: Readonly<Record<string, ReadonlyArray<{ address: string }> | undefined>>,
): void {
  const found = Object.values(interfaces).some((list) =>
    (list ?? []).some((i) => i.address === bindHost),
  );
  if (!found)
    throw new ConfigError("BROWSER_BIND_HOST não pertence a nenhuma interface deste container");
}
