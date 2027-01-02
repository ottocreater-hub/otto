import { isFieldErrorCode, type FieldErrorCode } from "@otto/shared/schemas";

/**
 * Códigos estáveis que as Server Actions devolvem em `FormState.code`. A UI escolhe o texto pelo
 * código, no idioma da pessoa (`forms.message.<código>` em messages/*.json). Nunca há frase aqui.
 */
export const FORM_CODES = [
  "beta_closed",
  "rate_limited",
  "waitlist_failed",
  "signup_failed",
  "signup_try_login",
  "email_not_confirmed",
  "invalid_credentials",
  "reset_email_failed",
  "reset_unavailable",
  "reset_link_invalid",
  "confirm_link_invalid",
  "same_password",
  "account_changed",
  "network",
  "generic",
] as const;
export type FormCode = (typeof FORM_CODES)[number];

/** Estado devolvido pelas Server Actions de auth para `useActionState`. Nunca inclui senhas nem texto. */
export type FormState = {
  status: "idle" | "error" | "success";
  /** Erro de cada campo, como código (`forms.fieldError.<código>`). */
  fieldErrors?: Partial<Record<string, FieldErrorCode>>;
  /** Para repopular o campo de e-mail após erro (e mostrar o e-mail na tela de sucesso). */
  email?: string;
  /**
   * Marcador estável para a UI escolher o que mostrar (nunca depende de texto):
   * - `beta_closed`: o cadastro foi recusado porque o beta é fechado (mostrar o link da lista de espera);
   * - `rate_limited`: excesso de tentativas (aviso neutro, sem vermelho);
   * - os demais: falhas com texto próprio por código.
   */
  code?: FormCode;
};

export const initialFormState: FormState = { status: "idle" };

/** Primeiro erro de cada campo, a partir dos `issues` de um ZodError. */
export function firstFieldErrors(
  issues: { path: PropertyKey[]; message: string }[],
): Partial<Record<string, FieldErrorCode>> {
  const result: Partial<Record<string, FieldErrorCode>> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === "string" && result[field] === undefined) {
      result[field] = isFieldErrorCode(issue.message) ? issue.message : "invalid";
    }
  }
  return result;
}
