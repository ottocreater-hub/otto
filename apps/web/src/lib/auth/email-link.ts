/** Links de e-mail que a página /confirm sabe mostrar: recuperação de senha e confirmação de conta. */
export type EmailLinkType = "recovery" | "email";
export type EmailLink = { type: EmailLinkType; tokenHash: string };

/**
 * Só `recovery` é aceito: a confirmação de e-mail está desligada no Auth de produção, então nenhum link `email` legítimo
 * existe. Para religar a confirmação: acrescente "email" aqui (nos dois apps), troque o `{{ .ConfirmationURL }}` de
 * supabase/templates/confirmation.html pelo endereço de /confirm (ver docs/deploy.md) e ajuste os testes.
 */
const ACCEPTED_TYPES: readonly EmailLinkType[] = ["recovery"];

/** Valida o que veio da URL ou do formulário. Só confere o formato: quem decide se o link vale é o Auth, no POST. */
export function parseEmailLink(tokenHash: unknown, type: unknown): EmailLink | null {
  if (typeof tokenHash !== "string" || !/^[A-Za-z0-9_-]{16,128}$/.test(tokenHash)) return null;
  const known = ACCEPTED_TYPES.find((item) => item === type);
  return known ? { type: known, tokenHash } : null;
}
