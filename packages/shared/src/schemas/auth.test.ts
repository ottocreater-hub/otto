import { describe, expect, it } from "vitest";
import {
  FIELD_ERROR_CODES,
  ForgotPasswordSchema,
  LoginSchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  ResetPasswordSchema,
  SignUpSchema,
  WaitlistSchema,
} from "./auth";

describe("SignUpSchema", () => {
  it("normaliza o e-mail (trim + minúsculas)", () => {
    const parsed = SignUpSchema.parse({ email: "  Ana@Example.COM ", password: "cafe-forte-1" });
    expect(parsed.email).toBe("ana@example.com");
  });

  it("recusa e-mail inválido ou vazio", () => {
    expect(SignUpSchema.safeParse({ email: "ana", password: "12345678" }).success).toBe(false);
    expect(SignUpSchema.safeParse({ email: "", password: "12345678" }).success).toBe(false);
  });

  it("recusa senha curta e senha longa demais", () => {
    const short = "a".repeat(PASSWORD_MIN_LENGTH - 1);
    const long = "a".repeat(PASSWORD_MAX_LENGTH + 1);
    expect(SignUpSchema.safeParse({ email: "a@b.co", password: short }).success).toBe(false);
    expect(SignUpSchema.safeParse({ email: "a@b.co", password: long }).success).toBe(false);
    const exact = "a".repeat(PASSWORD_MIN_LENGTH - 1) + "1";
    expect(SignUpSchema.safeParse({ email: "a@b.co", password: exact }).success).toBe(true);
  });

  it.each([
    ["12345678", "password_too_short"],
    ["abcde1234", "password_too_short"],
    ["1234567890", "password_needs_letter_and_number"],
    ["abcdefghij", "password_needs_letter_and_number"],
    ["ççççççççç1", "password_needs_letter_and_number"],
    ["password123", "password_too_common"],
    ["Senha12345", "password_too_common"],
  ])("senha nova %j é recusada com %s, no cadastro e na troca", (password, code) => {
    for (const result of [
      SignUpSchema.safeParse({ email: "a@b.co", password }),
      ResetPasswordSchema.safeParse({ password, confirmPassword: password }),
    ]) {
      expect(result.error?.issues[0]?.message).toBe(code);
    }
  });

  it("o login aceita as senhas antigas que a regra nova recusa", () => {
    for (const password of ["12345678", "password123", "abcdefgh"]) {
      expect(LoginSchema.safeParse({ email: "a@b.co", password }).success).toBe(true);
    }
  });

  it("recusa campos ausentes", () => {
    expect(SignUpSchema.safeParse({}).success).toBe(false);
  });
});

describe("LoginSchema", () => {
  it("não aplica a regra de tamanho mínimo no login", () => {
    expect(LoginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });

  it("exige senha", () => {
    expect(LoginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});

describe("WaitlistSchema", () => {
  it("normaliza o e-mail como o cadastro", () => {
    expect(WaitlistSchema.parse({ email: "  Ana@B16.TEST " }).email).toBe("ana@b16.test");
  });
  it.each(["", "x", "a@", "a@b"])("recusa %j", (email) => {
    expect(WaitlistSchema.safeParse({ email }).success).toBe(false);
  });
  it("recusa e-mail com mais de 254 caracteres", () => {
    expect(WaitlistSchema.safeParse({ email: `${"a".repeat(250)}@b16.test` }).success).toBe(false);
  });
});

describe("ForgotPasswordSchema", () => {
  it("valida só o e-mail", () => {
    expect(ForgotPasswordSchema.safeParse({ email: "a@b.co" }).success).toBe(true);
    expect(ForgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });
});

describe("ResetPasswordSchema", () => {
  it("exige senhas iguais", () => {
    const ok = ResetPasswordSchema.safeParse({
      password: "cafe-forte-1",
      confirmPassword: "cafe-forte-1",
    });
    const diff = ResetPasswordSchema.safeParse({
      password: "cafe-forte-1",
      confirmPassword: "cafe-forte-2",
    });
    expect(ok.success).toBe(true);
    expect(diff.success).toBe(false);
    if (!diff.success) {
      expect(diff.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });

  it("aplica o tamanho mínimo à nova senha", () => {
    expect(ResetPasswordSchema.safeParse({ password: "123", confirmPassword: "123" }).success).toBe(
      false,
    );
  });
});

describe("erros de campo saem como código estável (nunca frase)", () => {
  const bad = [
    () => SignUpSchema.safeParse({ email: "", password: "" }),
    () => SignUpSchema.safeParse({ email: "ana", password: "123" }),
    () =>
      SignUpSchema.safeParse({
        email: `${"a".repeat(300)}@example.com`,
        password: "x".repeat(100),
      }),
    () => LoginSchema.safeParse({ email: "", password: "" }),
    () => WaitlistSchema.safeParse({ email: "nao-e-email" }),
    () => ForgotPasswordSchema.safeParse({ email: "" }),
    () => ResetPasswordSchema.safeParse({ password: "12345678", confirmPassword: "outra-coisa" }),
    () => ResetPasswordSchema.safeParse({ password: "", confirmPassword: "" }),
  ];

  it("toda mensagem dos schemas é um código de FIELD_ERROR_CODES", () => {
    const messages = new Set<string>();
    for (const run of bad) {
      const result = run();
      expect(result.success).toBe(false);
      if (!result.success) for (const issue of result.error.issues) messages.add(issue.message);
    }
    expect(messages.size).toBeGreaterThan(3);
    for (const message of messages) {
      expect(FIELD_ERROR_CODES as readonly string[], message).toContain(message);
    }
  });
});
