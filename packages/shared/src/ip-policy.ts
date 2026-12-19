/**
 * Política de IP do Dino (SSRF, camadas 1 a 3 do plano da Semana 1, seção 5.2).
 *
 * Princípios:
 * - Lista de PERMISSÃO, não de bloqueio: só vale IP global e público.
 * - Falha fechada: qualquer entrada que não seja um IP em forma canônica é negada.
 * - Nunca lança exceção.
 * - Puro (sem Node), roda no browser e no worker. O proxy de saída usa a mesma função.
 *
 * Decisões da Helena (plano, seção 7.1-4):
 * - IPv6: só `2000::/3`, negando `2001::/23`, `2001:db8::/32`, `2002::/16` e `3fff::/20`.
 * - IPv4-mapeado (`::ffff:a.b.c.d`) é convertido e checado como IPv4.
 * - IPv4-compatível (`::a.b.c.d`) e NAT64 ficam fora de `2000::/3` e são negados.
 * - IPv4: tabela explícita de blocos, sem depender de `range()` do ipaddr.js.
 */
import ipaddr from "ipaddr.js";

export type IpDenyReason =
  "invalid_format" | "ipv4_reserved_range" | "ipv6_outside_global_unicast" | "ipv6_reserved_range";

export type IpClassification = { allowed: true } | { allowed: false; reason: IpDenyReason };

/** Blocos IPv4 NÃO públicos: [endereço de rede, tamanho do prefixo, descrição]. */
const IPV4_DENY_BLOCKS: ReadonlyArray<readonly [string, number, string]> = [
  ["0.0.0.0", 8, "este host/rede"],
  ["10.0.0.0", 8, "privado (RFC 1918)"],
  ["100.64.0.0", 10, "CGNAT (metadata de algumas nuvens)"],
  ["127.0.0.0", 8, "loopback"],
  ["168.63.129.16", 32, "WireServer da Azure (IP público, serviço do host; plano 7.4-2)"],
  ["169.254.0.0", 16, "link-local (metadata AWS/GCP/Azure)"],
  ["172.16.0.0", 12, "privado (RFC 1918)"],
  ["192.0.0.0", 24, "protocolo IETF"],
  ["192.0.2.0", 24, "documentação (TEST-NET-1)"],
  ["192.88.99.0", 24, "6to4 relay (obsoleto)"],
  ["192.168.0.0", 16, "privado (RFC 1918)"],
  ["198.18.0.0", 15, "benchmarking"],
  ["198.51.100.0", 24, "documentação (TEST-NET-2)"],
  ["203.0.113.0", 24, "documentação (TEST-NET-3)"],
  ["224.0.0.0", 4, "multicast"],
  ["240.0.0.0", 4, "reservado (inclui 255.255.255.255)"],
];

const IPV4_CANONICAL = /^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/;

function ipv4ToNumber(a: number, b: number, c: number, d: number): number {
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}

const IPV4_DENY_RANGES = IPV4_DENY_BLOCKS.map(([network, prefix]) => {
  const [a = 0, b = 0, c = 0, d = 0] = network.split(".").map(Number);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { network: (ipv4ToNumber(a, b, c, d) & mask) >>> 0, mask };
});

function classifyIpv4Octets(a: number, b: number, c: number, d: number): IpClassification {
  const n = ipv4ToNumber(a, b, c, d);
  for (const range of IPV4_DENY_RANGES) {
    if ((n & range.mask) >>> 0 === range.network) {
      return { allowed: false, reason: "ipv4_reserved_range" };
    }
  }
  return { allowed: true };
}

function classifyIpv4Text(text: string): IpClassification {
  if (!IPV4_CANONICAL.test(text)) return { allowed: false, reason: "invalid_format" };
  const octets = text.split(".").map(Number);
  if (octets.some((o) => o > 255)) return { allowed: false, reason: "invalid_format" };
  const [a = 0, b = 0, c = 0, d = 0] = octets;
  return classifyIpv4Octets(a, b, c, d);
}

function classifyIpv6Text(text: string): IpClassification {
  // Só hexadecimal, dois-pontos e (para IPv4 embutido) pontos. Sem zone id (`%eth0`) e sem colchetes.
  if (!/^[0-9a-fA-F:.]+$/.test(text) || !text.includes(":")) {
    return { allowed: false, reason: "invalid_format" };
  }
  // IPv4 embutido precisa estar em forma canônica (sem zeros à esquerda, sem formas curtas).
  if (text.includes(".") && !IPV4_CANONICAL.test(text.slice(text.lastIndexOf(":") + 1))) {
    return { allowed: false, reason: "invalid_format" };
  }
  if (!ipaddr.IPv6.isValid(text)) return { allowed: false, reason: "invalid_format" };

  const parts = ipaddr.IPv6.parse(text).parts;
  const [p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0, p7 = 0] = parts;

  // IPv4-mapeado de verdade: ::ffff:a.b.c.d. O ipaddr.js também reescreve `::a.b.c.d`
  // (IPv4-compatível) como mapeado; por isso a decisão exige o literal "ffff" no texto.
  const looksMapped = p0 === 0 && p1 === 0 && p2 === 0 && p3 === 0 && p4 === 0 && p5 === 0xffff;
  if (looksMapped && /ffff/i.test(text)) {
    return classifyIpv4Octets(p6 >> 8, p6 & 0xff, p7 >> 8, p7 & 0xff);
  }

  // Só 2000::/3 (unicast global).
  if (p0 < 0x2000 || p0 > 0x3fff) return { allowed: false, reason: "ipv6_outside_global_unicast" };

  const denied =
    (p0 === 0x2001 && p1 < 0x0200) || // 2001::/23 (Teredo, ORCHID e outros blocos de protocolo)
    (p0 === 0x2001 && p1 === 0x0db8) || // 2001:db8::/32 (documentação)
    p0 === 0x2002 || // 2002::/16 (6to4)
    (p0 === 0x3fff && p1 < 0x1000); // 3fff::/20 (documentação, RFC 9637)
  return denied ? { allowed: false, reason: "ipv6_reserved_range" } : { allowed: true };
}

/**
 * Decide se um IP literal (sem colchetes, sem porta, sem máscara) é público e pode receber conexão.
 * Aceita só IPv4 com quatro octetos decimais canônicos ou IPv6 canônico. Todo o resto é negado.
 */
export function classifyIp(input: unknown): IpClassification {
  if (typeof input !== "string" || input.length === 0 || input.length > 45) {
    return { allowed: false, reason: "invalid_format" };
  }
  try {
    return input.includes(":") ? classifyIpv6Text(input) : classifyIpv4Text(input);
  } catch {
    return { allowed: false, reason: "invalid_format" };
  }
}

/** Atalho booleano para quem só precisa de sim/não. */
export function isPublicIp(input: unknown): boolean {
  return classifyIp(input).allowed;
}
