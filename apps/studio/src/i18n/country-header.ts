const HEADER_NAME_PATTERN = /^[a-z0-9-]{1,64}$/i;

/** Nome do cabeçalho de país que a plataforma garante (env `DINO_TRUSTED_COUNTRY_HEADER`), se houver. */
export function trustedCountryHeader(): string | null {
  const name = process.env.DINO_TRUSTED_COUNTRY_HEADER?.trim();
  return name && HEADER_NAME_PATTERN.test(name) ? name.toLowerCase() : null;
}
