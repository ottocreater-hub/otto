/**
 * CIDR de laboratório (`EGRESS_TEST_ALLOW_CIDR`, plano 7.4 D-6).
 * Só vale em `DINO_ENV=test`. Aqui ficam as regras para o proxy RECUSAR iniciar com um CIDR perigoso.
 */
import ipaddr from "ipaddr.js";

type Range = [ipaddr.IPv4 | ipaddr.IPv6, number];

export interface Cidr {
  readonly text: string;
  readonly kind: "ipv4" | "ipv6";
  readonly range: Range;
}

/** Faixas que nenhum CIDR de laboratório pode tocar (nem de leve). */
const ALWAYS_DENIED_TEXT = [
  "0.0.0.0/8",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "100.64.0.0/10",
  "224.0.0.0/4",
  "240.0.0.0/4",
  "::1/128",
  "fe80::/10",
  "fd00:ec2::/32",
] as const;

const ALWAYS_DENIED: Range[] = ALWAYS_DENIED_TEXT.map((text) => ipaddr.parseCIDR(text));

const MIN_PREFIX_V4 = 24;
const MIN_PREFIX_V6 = 120;

export type CidrParseResult = { ok: true; cidrs: Cidr[] } | { ok: false; error: string };

function sameKind(a: ipaddr.IPv4 | ipaddr.IPv6, b: ipaddr.IPv4 | ipaddr.IPv6): boolean {
  return a.kind() === b.kind();
}

function contains(range: Range, address: ipaddr.IPv4 | ipaddr.IPv6): boolean {
  return sameKind(range[0], address) && address.match(range);
}

function parseOne(raw: string): { ok: true; cidr: Cidr } | { ok: false; error: string } {
  const text = raw.trim();
  if (!/^[0-9a-fA-F:.]+\/\d{1,3}$/.test(text)) {
    return { ok: false, error: `CIDR inválido: "${text.slice(0, 64)}"` };
  }
  let range: Range;
  try {
    range = ipaddr.parseCIDR(text);
  } catch {
    return { ok: false, error: `CIDR inválido: "${text.slice(0, 64)}"` };
  }
  const [network, prefix] = range;
  const kind = network.kind();
  if (kind === "ipv6" && (network as ipaddr.IPv6).isIPv4MappedAddress()) {
    return { ok: false, error: `CIDR IPv4-mapeado não é aceito: ${text}` };
  }
  const minPrefix = kind === "ipv4" ? MIN_PREFIX_V4 : MIN_PREFIX_V6;
  if (prefix < minPrefix) {
    return { ok: false, error: `CIDR largo demais (mínimo /${minPrefix} em ${kind}): ${text}` };
  }
  // O endereço precisa ser o início da faixa (sem bits soltos): evita CIDR "enganoso".
  const octets = network.toByteArray();
  const bits = octets.length * 8;
  for (let bit = prefix; bit < bits; bit += 1) {
    const byte = octets[bit >> 3] ?? 0;
    if ((byte >> (7 - (bit & 7))) & 1) {
      return { ok: false, error: `CIDR com bits fora do prefixo: ${text}` };
    }
  }
  const lastOctets = [...octets];
  for (let bit = prefix; bit < bits; bit += 1) {
    lastOctets[bit >> 3] = (lastOctets[bit >> 3] ?? 0) | (1 << (7 - (bit & 7)));
  }
  const last = kind === "ipv4" ? new ipaddr.IPv4(lastOctets) : ipaddr.fromByteArray(lastOctets);
  for (const denied of ALWAYS_DENIED) {
    if (contains(denied, network) || contains(denied, last) || contains(range, denied[0])) {
      return { ok: false, error: `CIDR toca faixa sempre negada: ${text}` };
    }
  }
  return { ok: true, cidr: { text, kind, range } };
}

/** Lista separada por vírgula. Vazia ou com qualquer item ruim ⇒ erro (o proxy não sobe). */
export function parseAllowCidrs(raw: string): CidrParseResult {
  const parts = raw.split(",");
  const cidrs: Cidr[] = [];
  for (const part of parts) {
    if (part.trim() === "")
      return { ok: false, error: "EGRESS_TEST_ALLOW_CIDR vazio ou com item vazio" };
    const parsed = parseOne(part);
    if (!parsed.ok) return parsed;
    cidrs.push(parsed.cidr);
  }
  return { ok: true, cidrs };
}

/** `true` se o IP (texto) está em algum CIDR da lista. Falha fechada em texto inválido. */
export function inAllowedCidrs(address: string, cidrs: readonly Cidr[]): boolean {
  if (cidrs.length === 0) return false;
  let parsed: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    if (!ipaddr.isValid(address)) return false;
    parsed = ipaddr.parse(address);
  } catch {
    return false;
  }
  if (parsed.kind() === "ipv6" && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) return false;
  return cidrs.some((cidr) => contains(cidr.range, parsed));
}
