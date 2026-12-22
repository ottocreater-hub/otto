import { z } from "zod";

/**
 * Regra de senha nova (cadastro e troca): mínimo, uma letra e um número, fora da lista de senhas comuns. O mínimo e
 * "letra e número" são os mesmos do Supabase (`minimum_password_length` e `password_requirements: letters_digits`
 * em config.jsonc); a lista é só daqui. O login não aplica nada disso: senha antiga continua entrando.
 */
export const PASSWORD_MIN_LENGTH = 10;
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
  "password_needs_letter_and_number",
  "password_too_common",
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

/** Só as que passariam no resto da regra (10+ com letra e número). Comparação sem diferenciar maiúsculas. */
const COMMON_PASSWORDS = new Set(
  `password123 password1234 password12345 passw0rd123 p@ssw0rd123 qwerty12345 qwerty123456 qwertyuiop1
   1qaz2wsx3edc 1q2w3e4r5t 1q2w3e4r5t6y q1w2e3r4t5 zaq12wsxcde3 asdfghjkl1 abc1234567 abcd123456
   a123456789 123456789a 123456789q 1234567890a a1234567890 iloveyou123 welcome1234 welcome12345
   admin12345 admin123456 letmein1234 monkey12345 dragon12345 football123 superman123 princess123
   senha12345 senha123456 minhasenha1 minhasenha123 mudar12345 mudar123456 brasil12345 flamengo123
   contrasena1 contrasena123 contraseña123 micontraseña1 otto123456 dino123456`.split(/\s+/),
);

const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, "password_too_short" satisfies FieldErrorCode)
  .max(PASSWORD_MAX_LENGTH, "password_too_long" satisfies FieldErrorCode)
  // Só letras a-z contam, como no Supabase.
  .regex(/^(?=.*[A-Za-z])(?=.*[0-9])/s, "password_needs_letter_and_number" satisfies FieldErrorCode)
  .refine(
    (value) => !COMMON_PASSWORDS.has(value.toLowerCase()),
    "password_too_common" satisfies FieldErrorCode,
  );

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
