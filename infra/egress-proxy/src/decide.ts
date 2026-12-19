/**
 * Decisão sobre um destino (host, porta): a política autoritativa da camada L3 do SSRF.
 * Decide pelo IP RESOLVIDO e devolve os IPs checados; quem conecta usa só esses IPs (sem segunda resolução).
 */
import { classifyIp, isBlockedHostname } from "@dino/shared";
import { resolveAndCheck, type DnsResolver } from "@dino/shared/server";

import { inAllowedCidrs, type Cidr } from "./cidr";

export type DenyReason =
  | "port_not_allowed"
  | "hostname_blocked"
  | "hostname_invalid"
  | "ip_literal_non_canonical"
  | "blocked_ip"
  | "userinfo_not_allowed"
  | "method_not_allowed";

export type Decision =
  | { action: "allow"; addresses: string[] }
  | { action: "deny"; reason: DenyReason }
  /** Não é negação de política: o DNS não respondeu direito. Sem cabeçalho de negação e sem registro. */
  | { action: "error"; status: 502 | 504; reason: "dns_failed" | "dns_timeout" | "no_addresses" };

export interface DecideContext {
  resolver?: DnsResolver | undefined;
  dnsTimeoutMs: number;
  allowCidrs: readonly Cidr[];
}

const MAX_HOSTNAME_LENGTH = 253;
const VALID_LABEL = /^[a-z0-9_-]{1,63}$/;
/** Rótulo "numérico": decimal, octal/hex estilo inet_aton (`0x7f`) ou vazio de letras. */
const NUMERIC_LABEL = /^(?:\d+|0x[0-9a-f]*)$/;

function allowedIp(address: string, cidrs: readonly Cidr[]): boolean {
  return classifyIp(address).allowed || inAllowedCidrs(address, cidrs);
}

/** `host` sem colchetes (IPv6 chega sem eles). Não lança. */
export async function decideTarget(rawHost: string, context: DecideContext): Promise<Decision> {
  const deny = (reason: DenyReason): Decision => ({ action: "deny", reason });

  // IPv6 literal (veio de colchetes): só forma canônica pública (ou CIDR de laboratório).
  if (rawHost.includes(":")) {
    const result = classifyIp(rawHost);
    if (!result.allowed && result.reason === "invalid_format")
      return deny("ip_literal_non_canonical");
    return allowedIp(rawHost, context.allowCidrs)
      ? { action: "allow", addresses: [rawHost] }
      : deny("blocked_ip");
  }

  let host = rawHost.toLowerCase();
  if (host.endsWith(".")) host = host.slice(0, -1); // só UM ponto final
  if (host.length === 0 || host.length > MAX_HOSTNAME_LENGTH || host.endsWith(".")) {
    return deny("hostname_invalid");
  }
  const labels = host.split(".");

  // `2130706433`, `0x7f000001`, `017700000001`, `127.1`: nenhum resolvedor deve interpretar isto.
  if (labels.every((label) => NUMERIC_LABEL.test(label))) {
    const result = classifyIp(host);
    if (result.allowed || (!result.allowed && result.reason !== "invalid_format")) {
      return allowedIp(host, context.allowCidrs)
        ? { action: "allow", addresses: [host] }
        : deny("blocked_ip");
    }
    return deny("ip_literal_non_canonical");
  }

  // Nome sem ponto (`fake-internal`, `localhost`, nomes de serviço do Docker): nunca vai para DNS.
  if (labels.length < 2) return deny("hostname_invalid");
  if (isBlockedHostname(host)) return deny("hostname_blocked");
  if (!labels.every((label) => VALID_LABEL.test(label))) return deny("hostname_invalid");

  const result = await resolveAndCheck(host, {
    ...(context.resolver ? { resolver: context.resolver } : {}),
    timeoutMs: context.dnsTimeoutMs,
    isAddressAllowed: (address) => allowedIp(address, context.allowCidrs),
  });
  if (result.ok) return { action: "allow", addresses: [...new Set(result.addresses)] };
  switch (result.reason) {
    case "blocked_ip":
      return deny("blocked_ip");
    case "dns_timeout":
      return { action: "error", status: 504, reason: "dns_timeout" };
    case "no_addresses":
      return { action: "error", status: 502, reason: "no_addresses" };
    case "dns_failed":
      return { action: "error", status: 502, reason: "dns_failed" };
  }
}
