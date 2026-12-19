/**
 * Checagem do build de produção: `NEXT_PUBLIC_SITE_URL` é obrigatória e tem de ser uma URL http(s)
 * absoluta. Sem ela, `getSiteUrl()` cai em localhost e quebra og:image, canonical, hreflang e os
 * links de e-mail (confirmação e reset de senha). Em dev e nos testes o fallback continua valendo.
 */
export function assertSiteUrl(value: string | undefined): void {
  const raw = value?.trim() ?? "";
  let valid = false;
  try {
    const url = new URL(raw);
    valid = (url.protocol === "https:" || url.protocol === "http:") && url.hostname !== "";
  } catch {
    valid = false;
  }
  if (!valid) {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL é obrigatória no build de produção e deve ser uma URL http(s) absoluta " +
        "(ex.: https://dino.example). Veja apps/studio/.env.example.",
    );
  }
}
