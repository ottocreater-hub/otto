import type { FormState } from "@/lib/auth/form-state";

/**
 * Constantes da lista de espera. Os textos da UI ficam em `messages/*.json` (`waitlist.*`): a tela
 * escolhe a frase pelo código da action, no idioma da página, e nunca mostra texto do servidor ou do banco.
 */

/** Campo isca: escondido na tela; só robô preenche. */
export const WAITLIST_HONEYPOT_FIELD = "website";

/** Erro de formato do e-mail vindo do banco (SQLSTATE 22023, `invalid_email`). */
export const WAITLIST_INVALID_EMAIL_PG_CODE = "22023";

export type WaitlistErrorCode = "rate_limited" | "waitlist_failed";

/**
 * Código do erro que aparece abaixo do formulário (sem vermelho), a partir do `code` da action (nunca de frase).
 * Só dois são possíveis: o limite de tentativas e a falha genérica. O erro de campo aparece no próprio campo.
 */
export function waitlistErrorCode(state: FormState): WaitlistErrorCode | null {
  if (state.status !== "error" || state.fieldErrors?.email) return null;
  return state.code === "rate_limited" ? "rate_limited" : "waitlist_failed";
}
