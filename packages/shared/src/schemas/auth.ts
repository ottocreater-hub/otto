import { z } from "zod";

/** Mínimo de senha: igual ao `minimum_password_length` do Supabase local (config.jsonc). */
export const PASSWORD_MIN_LENGTH = 8;
/** Limite do bcrypt/Supabase: acima de 72 bytes a senha é truncada ou recusada. */
export const PASSWORD_MAX_LENGTH = 72;

/**
 * Os erros de campo saem como CÓDIGO estável (nunca frase): a web escolhe o texto no idioma da pessoa
 * (`forms.fieldError.<código>` em apps/web/messages). Os limites de tamanho são constantes exportadas
 * acima; a tela os passa como argumento da mensagem.
 */
export const FIELD_ERROR_CODES = [
  "email_required",
  "email_too_long",
  "invalid_email",
  "password_required",
  "password_too_short",
  "password_too_long",
  "wrong_password",
  "passwords_mismatch",
  /** Reserva: nenhum schema o usa; a web mostra um texto genérico se vier um código desconhecido. */
  "invalid",
] as const satisfies readonly string[];
export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

export function isFieldErrorCode(value: unknown): value is FieldErrorCode {
  return typeof value === "string" && (FIELD_ERROR_CODES as readonly string[]).includes(value);
}

const email = z
  .string()
  .trim()
  .min(1, "email_required" satisfies FieldErrorCode)
  .max(254, "email_too_long" satisfies FieldErrorCode)
  .pipe(z.email("invalid_email" satisfies FieldErrorCode))
  .transform((value) => value.toLowerCase());

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, "password_too_short" satisfies FieldErrorCode)
  .max(PASSWORD_MAX_LENGTH, "password_too_long" satisfies FieldErrorCode);

export const SignUpSchema = z.object({ email, password: newPassword });
export type SignUpInput = z.infer<typeof SignUpSchema>;

/** No login a senha só precisa existir: a regra de formato fica no cadastro. */
export const LoginSchema = z.object({
  email,
  password: z
    .string()
    .min(1, "password_required" satisfies FieldErrorCode)
    .max(PASSWORD_MAX_LENGTH, "wrong_password" satisfies FieldErrorCode),
});
export type LoginInput = z.infer<typeof LoginSchema>;

/** Lista de espera do beta: só o e-mail, com a mesma regra do cadastro. */
export const WaitlistSchema = z.object({ email });
export type WaitlistInput = z.infer<typeof WaitlistSchema>;

export const ForgotPasswordSchema = z.object({ email });
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;

export const ResetPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "passwords_mismatch" satisfies FieldErrorCode,
  });
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
