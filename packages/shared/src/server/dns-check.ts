/**
 * Resolução de DNS + checagem de IP (camada L1/L2 do SSRF, plano seção 5 e esclarecimentos 7.1-5).
 * Só Node: fica em `@dino/shared/server`, nunca no entry do navegador.
 *
 * Devolve os endereços resolvidos para o egress-proxy conectar neles (evita DNS rebinding entre checagem e uso).
 */
import { promises as dns } from "node:dns";

import { classifyIp } from "../ip-policy";

export type DnsFamily = 4 | 6;

/** Resolve `host` para uma família de IP. Rejeita com erro (com `code`) quando falha. */
export type DnsResolver = (host: string, family: DnsFamily) => Promise<string[]>;

export interface ResolveAndCheckOptions {
  resolver?: DnsResolver;
  /** Tempo máximo por família, em ms. Padrão: 3000. */
  timeoutMs?: number;
  /**
   * Decide se um IP resolvido pode receber conexão. Padrão: `classifyIp(address).allowed`.
   * Só o egress-proxy troca isto (para o CIDR do laboratório, em `DINO_ENV=test`); a web e o orchestrator usam o padrão.
   */
  isAddressAllowed?: (address: string) => boolean;
}

export type ResolveAndCheckFailureReason =
  "dns_failed" | "dns_timeout" | "blocked_ip" | "no_addresses";

export type ResolveAndCheckResult =
  { ok: true; addresses: string[] } | { ok: false; reason: ResolveAndCheckFailureReason };

export const DEFAULT_DNS_TIMEOUT_MS = 3000;

export const defaultResolver: DnsResolver = async (host, family) => {
  const records = await dns.lookup(host, { family, all: true, verbatim: true });
  return records.map((record) => record.address);
};

type FamilyOutcome =
  | { kind: "addresses"; addresses: string[] }
  | { kind: "empty"; notFound: boolean }
  | { kind: "timeout" }
  | { kind: "fail" };

const TIMEOUT_CODES = new Set(["TIMEOUT", "ETIMEOUT", "ETIMEDOUT"]);
const EMPTY_CODES = new Set(["ENODATA", "ENOTFOUND"]);

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

const TIMED_OUT = Symbol("timed_out");

async function queryFamily(
  resolver: DnsResolver,
  host: string,
  family: DnsFamily,
  timeoutMs: number,
): Promise<FamilyOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });
  try {
    // `Promise.resolve().then` captura também resolvers que lançam de forma síncrona.
    const lookup = Promise.resolve().then(() => resolver(host, family));
    lookup.catch(() => undefined); // se o timeout vencer, evita rejeição não tratada depois
    const result = await Promise.race([lookup, timeout]);
    if (result === TIMED_OUT) return { kind: "timeout" };
    const addresses = Array.isArray(result)
      ? result.filter((a): a is string => typeof a === "string")
      : [];
    return addresses.length > 0
      ? { kind: "addresses", addresses }
      : { kind: "empty", notFound: false };
  } catch (error) {
    const code = errorCode(error);
    if (code !== undefined && TIMEOUT_CODES.has(code)) return { kind: "timeout" };
    if (code !== undefined && EMPTY_CODES.has(code))
      return { kind: "empty", notFound: code === "ENOTFOUND" };
    return { kind: "fail" };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Resolve A e AAAA em paralelo e confere cada IP com `classifyIp`.
 *
 * - Qualquer IP não público ⇒ `blocked_ip` (mesmo que a outra família tenha falhado).
 * - AAAA ausente (ENODATA/ENOTFOUND) conta como lista vazia; AAAA com timeout/SERVFAIL e A válido ⇒ sucesso.
 * - Sem nenhum endereço: falha de DNS ⇒ `dns_failed`, tempo esgotado ⇒ `dns_timeout`,
 *   nome inexistente ⇒ `dns_failed`, resposta vazia ⇒ `no_addresses`.
 */
export async function resolveAndCheck(
  host: string,
  options: ResolveAndCheckOptions = {},
): Promise<ResolveAndCheckResult> {
  const resolver = options.resolver ?? defaultResolver;
  const timeoutMs = options.timeoutMs ?? DEFAULT_DNS_TIMEOUT_MS;
  const isAddressAllowed =
    options.isAddressAllowed ?? ((address: string) => classifyIp(address).allowed);

  const [a, aaaa] = await Promise.all([
    queryFamily(resolver, host, 4, timeoutMs),
    queryFamily(resolver, host, 6, timeoutMs),
  ]);
  const outcomes = [a, aaaa];

  const addresses: string[] = [];
  for (const outcome of outcomes) {
    if (outcome.kind === "addresses") addresses.push(...outcome.addresses);
  }

  if (addresses.some((address) => !isAddressAllowed(address))) {
    return { ok: false, reason: "blocked_ip" };
  }
  if (addresses.length > 0) return { ok: true, addresses };

  if (outcomes.some((o) => o.kind === "fail")) return { ok: false, reason: "dns_failed" };
  if (outcomes.some((o) => o.kind === "timeout")) return { ok: false, reason: "dns_timeout" };
  if (outcomes.some((o) => o.kind === "empty" && o.notFound))
    return { ok: false, reason: "dns_failed" };
  return { ok: false, reason: "no_addresses" };
}
