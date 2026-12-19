import ipaddr from "ipaddr.js";

import { classifyIp, parseTargetUrl, TARGET_URL_POLICY, type ScanErrorCode } from "@dino/shared";
import { resolveAndCheck, type DnsResolver } from "@dino/shared/server";

/**
 * Camada L2 do SSRF (plano 5.4): o orchestrator revalida a URL e o DNS ANTES de abrir o navegador.
 * O egress-proxy (L3) continua sendo a barreira que decide pelo IP resolvido; esta camada só impede que um alvo
 * obviamente proibido (por exemplo, inserido direto no banco) chegue a gerar tráfego.
 *
 * Falha de DNS aqui NÃO reprova o scan: o proxy decide e a navegação vira `inconclusive`.
 */

export interface ValidatedTarget {
  readonly href: string;
  readonly host: string;
  readonly port: number;
}

export type ValidationResult =
  { ok: true; target: ValidatedTarget } | { ok: false; code: ScanErrorCode; reason: string };

const INVALID_REASONS = new Set([
  "invalid_url",
  "url_too_long",
  "scheme_not_allowed",
  "hostname_invalid",
]);

export interface ValidateOptions {
  resolver?: DnsResolver;
  dnsTimeoutMs?: number;
  /** IPs exatos de laboratório (só em `DINO_ENV=test`). */
  testAllowIps?: readonly string[];
}

function normalizeIp(address: string): string | null {
  try {
    return ipaddr.parse(address).toString();
  } catch {
    return null;
  }
}

export async function validateTarget(
  targetUrl: string,
  options: ValidateOptions = {},
): Promise<ValidationResult> {
  const parsed = parseTargetUrl(targetUrl, TARGET_URL_POLICY);
  if (!parsed.ok) {
    return {
      ok: false,
      code: INVALID_REASONS.has(parsed.reason) ? "invalid_target" : "target_blocked",
      reason: parsed.reason,
    };
  }

  const allowed = new Set(
    (options.testAllowIps ?? []).map(normalizeIp).filter((ip): ip is string => ip !== null),
  );
  const isAddressAllowed = (address: string): boolean => {
    if (classifyIp(address).allowed) return true;
    const normalized = normalizeIp(address);
    return normalized !== null && allowed.has(normalized);
  };

  const dns = await resolveAndCheck(parsed.url.hostname, {
    ...(options.resolver ? { resolver: options.resolver } : {}),
    ...(options.dnsTimeoutMs ? { timeoutMs: options.dnsTimeoutMs } : {}),
    isAddressAllowed,
  });
  if (!dns.ok && dns.reason === "blocked_ip") {
    return { ok: false, code: "target_blocked", reason: "blocked_ip" };
  }

  const defaultPort = parsed.url.protocol === "https:" ? 443 : 80;
  const port = parsed.url.port === "" ? defaultPort : Number(parsed.url.port);
  return { ok: true, target: { href: parsed.href, host: parsed.url.hostname, port } };
}
