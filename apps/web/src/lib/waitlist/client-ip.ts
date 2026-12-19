import { isIP } from "node:net";

/**
 * IP do cliente para o rate limit. Lê SÓ o cabeçalho que a plataforma de deploy garante, cujo nome vem de
 * `DINO_TRUSTED_IP_HEADER` (ex.: `cf-connecting-ip`). Nunca usa `x-forwarded-for`: o cliente controla o primeiro valor.
 *
 * - Sem a env (desenvolvimento local): todos caem numa chave única, "local".
 * - Com a env mas sem cabeçalho ou com valor que não é um IP: "unknown" (um balde compartilhado, o mais restritivo).
 */
export function clientIp(
  headers: Headers,
  trustedHeader: string | undefined = process.env.DINO_TRUSTED_IP_HEADER,
): string {
  const name = trustedHeader?.trim();
  if (!name) return "local";

  const value = headers.get(name)?.trim();
  if (!value || value.length > 45 || isIP(value) === 0) return "unknown";
  return value.toLowerCase();
}
