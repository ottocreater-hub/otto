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
    const parsed = SignUpSchema.parse({ email: "  Ana@Example.COM ", password: "12345678" });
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
    expect(
      SignUpSchema.safeParse({ email: "a@b.co", password: "a".repeat(PASSWORD_MIN_LENGTH) })
        .success,
    ).toBe(true);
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
    const ok = ResetPasswordSchema.safeParse({ password: "12345678", confirmPassword: "12345678" });
    const diff = ResetPasswordSchema.safeParse({
      password: "12345678",
      confirmPassword: "12345679",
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
