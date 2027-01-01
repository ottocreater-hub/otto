import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
  signInWithOAuth: vi.fn(),
};
const rpc = vi.fn();
const jar = vi.hoisted(() => ({ set: vi.fn(), delete: vi.fn() }));

const emailDelivery = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("@/lib/auth/email-delivery", () => ({ isEmailDeliveryOn: emailDelivery }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth, rpc }) }));
const request = {
  cookie: undefined as string | undefined,
  desktop: undefined as string | undefined,
  seen: undefined as string | undefined,
  acceptLanguage: null as string | null,
};
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: jar.set,
    delete: jar.delete,
    get: (name: string) => {
      const value = name === "otto_locale" ? request.cookie : undefined;
      const desktop = name === "otto-desktop-next" ? request.desktop : undefined;
      const seen = name === "otto-desktop-seen" ? request.seen : undefined;
      const found = value ?? desktop ?? seen;
      return found ? { value: found } : undefined;
    },
  }),
  headers: async () => ({
    get: (name: string) => (name === "accept-language" ? request.acceptLanguage : null),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import {
  confirmEmailLink,
  createPassword,
  login,
  logout,
  requestPasswordReset,
  resetPassword,
  signInWithProvider,
  signUp,
} from "./actions";
import { DEFAULT_AFTER_LOGIN } from "./paths";
import { initialFormState } from "./form-state";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const credentials = { email: "Ana@Example.com", password: "senha-forte-1" };

/** O campo `account` de um formulário aberto por outra conta, sem valor ou sem o campo. */
const OTHER_ACCOUNTS: [string, Record<string, string>][] = [
  ["de outra conta", { account: "u2" }],
  ["vazia", { account: "" }],
  ["ausente", {}],
];

beforeEach(() => {
  vi.clearAllMocks();
  request.cookie = undefined;
  request.desktop = undefined;
  request.seen = undefined;
  request.acceptLanguage = null;
  emailDelivery.mockResolvedValue(true);
});

describe("signUp", () => {
  it("responde igual para e-mail novo e e-mail já cadastrado", async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    const created = await signUp(initialFormState, form(credentials));

    auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "user_already_exists", status: 422 },
    });
    const existing = await signUp(initialFormState, form(credentials));

    expect(created.status).toBe("success");
    expect(existing).toEqual(created);
  });

  it("normaliza o e-mail e valida antes de chamar o Supabase", async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    await signUp(initialFormState, form(credentials));
    expect(auth.signUp.mock.calls[0]?.[0].email).toBe("ana@example.com");

    const invalid = await signUp(initialFormState, form({ email: "x", password: "curta" }));
    expect(invalid.status).toBe("error");
    expect(invalid.fieldErrors).toEqual({ email: "invalid_email", password: "password_too_short" });
    expect(auth.signUp).toHaveBeenCalledTimes(1);
  });

  it("avisa limite de tentativas sem vazar detalhes", async () => {
    auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "over_email_send_rate_limit", status: 429 },
    });
    const state = await signUp(initialFormState, form(credentials));
    expect(state).toEqual({ status: "error", code: "rate_limited", email: "ana@example.com" });
  });
});

describe("signUp grava o idioma do usuário", () => {
  async function localeSent(): Promise<unknown> {
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    await signUp(initialFormState, form(credentials));
    return auth.signUp.mock.calls[0]?.[0].options.data;
  }

  it("usa o cookie do site", async () => {
    request.cookie = "pt-BR";
    expect(await localeSent()).toEqual({ locale: "pt-BR" });
  });

  it("sem cookie, usa o Accept-Language", async () => {
    request.acceptLanguage = "es-MX,es;q=0.9,en;q=0.5";
    expect(await localeSent()).toEqual({ locale: "es" });
  });

  it("sem sinal nenhum, cai em inglês", async () => {
    expect(await localeSent()).toEqual({ locale: "en" });
  });

  it("nunca repassa um cookie fora da lista de idiomas", async () => {
    request.cookie = "{{ .Token }}";
    request.acceptLanguage = "fr";
    expect(await localeSent()).toEqual({ locale: "en" });
  });
});

describe("signUp no beta fechado", () => {
  it.each([
    [
      "status 403 do gancho",
      { status: 403, code: "unexpected_failure", message: "signup_not_allowed" },
    ],
    ["código signup_not_allowed", { status: 400, code: "signup_not_allowed" }],
  ])("mostra a mensagem fixa (%s) sem vazar o texto do servidor", async (_name, error) => {
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error });
    const state = await signUp(initialFormState, form(credentials));

    expect(state).toEqual({ status: "error", code: "beta_closed", email: "ana@example.com" });
    expect(JSON.stringify(state)).not.toContain("unexpected_failure");
  });

  it("e-mail já cadastrado continua igual a um cadastro novo (anti-enumeração)", async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    const created = await signUp(initialFormState, form(credentials));
    auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "user_already_exists", status: 422 },
    });
    expect(await signUp(initialFormState, form(credentials))).toEqual(created);
  });

  it("outro erro continua com a mensagem genérica", async () => {
    auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "unexpected_failure", status: 500 },
    });
    const state = await signUp(initialFormState, form(credentials));
    expect(state.code).toBe("signup_failed");
    expect(state).not.toHaveProperty("message");
  });
});

describe("sem envio de e-mail", () => {
  beforeEach(() => emailDelivery.mockResolvedValue(false));

  it("cadastro com e-mail já usado manda entrar, sem prometer caixa de entrada", async () => {
    auth.signUp.mockResolvedValueOnce({
      data: { session: null },
      error: { code: "user_already_exists", status: 422 },
    });
    expect(await signUp(initialFormState, form(credentials))).toEqual({
      status: "error",
      code: "signup_try_login",
      email: "ana@example.com",
    });
  });

  it("cadastro novo continua entrando direto", async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: {} }, error: null });
    await expect(signUp(initialFormState, form(credentials))).rejects.toThrow("REDIRECT:/");
  });

  it("recuperação de senha não chama o Supabase nem promete e-mail", async () => {
    const state = await requestPasswordReset(initialFormState, form(credentials));
    expect(state).toEqual({
      status: "error",
      code: "reset_unavailable",
      email: "ana@example.com",
    });
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("requestPasswordReset com envio de e-mail", () => {
  it("responde sucesso neutro", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const state = await requestPasswordReset(initialFormState, form(credentials));
    expect(state).toEqual({ status: "success", email: "ana@example.com" });
  });
});

describe("login", () => {
  it("usa o mesmo código para senha errada e e-mail inexistente", async () => {
    auth.signInWithPassword.mockResolvedValue({
      error: { code: "invalid_credentials", status: 400 },
    });
    const state = await login(initialFormState, form(credentials));
    expect(state).toMatchObject({ status: "error", code: "invalid_credentials" });
  });

  it("ignora next externo e vai para o dashboard", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await expect(
      login(initialFormState, form({ ...credentials, next: "https://evil.com" })),
    ).rejects.toThrow("REDIRECT:/today");
  });

  it("segue next interno protegido", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await expect(
      login(initialFormState, form({ ...credentials, next: "/calendar?d=2026-12-15" })),
    ).rejects.toThrow("REDIRECT:/calendar?d=2026-12-15");
  });
});

describe("resetPassword", () => {
  const fields = { password: "nova-senha-forte-1", confirmPassword: "nova-senha-forte-1" };
  const passwords = { ...fields, account: "u1" };

  it("depois de trocar a senha vai para o caminho fixo com ?updated=1", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: null });
    await expect(resetPassword(initialFormState, form(passwords))).rejects.toThrow(
      "REDIRECT:/today?updated=1",
    );
    expect(auth.updateUser).toHaveBeenCalledWith({ password: passwords.password });
  });

  it.each(OTHER_ACCOUNTS)("conta do formulário %s: não troca a senha", async (_, account) => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: null });
    await expect(resetPassword(initialFormState, form({ ...fields, ...account }))).resolves.toEqual(
      {
        status: "error",
        code: "account_changed",
      },
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("sem sessão de recuperação não troca a senha nem redireciona", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    const state = await resetPassword(initialFormState, form(passwords));
    expect(state.status).toBe("error");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("não redireciona quando a troca falha", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: { code: "same_password", status: 422 } });
    const state = await resetPassword(initialFormState, form(passwords));
    expect(state).toEqual({ status: "error", code: "same_password" });
  });
});

describe("confirmEmailLink (botão Continuar)", () => {
  const token_hash = "pkce_0123456789abcdef0123456789abcdef";

  it("o link de recuperação é consumido e vai para /reset-password", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null });
    await expect(
      confirmEmailLink(initialFormState, form({ token_hash, type: "recovery" })),
    ).rejects.toThrow("REDIRECT:/reset-password");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash });
  });

  it("link vencido ou usado devolve reset_link_invalid, sem redirecionar", async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: "otp_expired", status: 403 } });
    const state = await confirmEmailLink(initialFormState, form({ token_hash, type: "recovery" }));
    expect(state).toEqual({ status: "error", code: "reset_link_invalid" });
  });

  it.each([
    // Confirmação de e-mail desligada: `email` é recusado até ser religado (ver email-link.ts).
    { token_hash, type: "email" },
    { token_hash, type: "magiclink" },
    { token_hash, type: "email_change" },
    { token_hash: "curto", type: "recovery" },
    { token_hash: "", type: "recovery" },
  ])("formulário inválido %o não chama o Auth", async (values) => {
    const state = await confirmEmailLink(initialFormState, form(values));
    expect(state.status).toBe("error");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

describe("pedido do aplicativo esperando no cookie", () => {
  const pending = `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`;

  it("vale depois de entrar sem ?next=, de criar conta e de recuperar a senha", async () => {
    request.desktop = pending;
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await expect(login(initialFormState, form(credentials))).rejects.toThrow(`REDIRECT:${pending}`);

    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    await expect(signUp(initialFormState, form(credentials))).rejects.toThrow(
      `REDIRECT:${pending}`,
    );

    // A recuperação passa primeiro pela troca de senha.
    auth.verifyOtp.mockResolvedValue({ error: null });
    await expect(
      confirmEmailLink(initialFormState, form({ token_hash: "a".repeat(56), type: "recovery" })),
    ).rejects.toThrow("REDIRECT:/reset-password");

    auth.getUser.mockResolvedValue({ data: { user: { id: "u" } } });
    auth.updateUser.mockResolvedValue({ error: null });
    await expect(
      resetPassword(
        initialFormState,
        form({ password: "senha-nova-1", confirmPassword: "senha-nova-1", account: "u" }),
      ),
    ).rejects.toThrow(`REDIRECT:${pending}`);
  });

  it("o ?next= explícito ganha e cookie adulterado é ignorado", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    request.desktop = pending;
    await expect(login(initialFormState, form({ ...credentials, next: "/board" }))).rejects.toThrow(
      "REDIRECT:/board",
    );

    request.desktop = "https://evil.test/";
    await expect(login(initialFormState, form(credentials))).rejects.toThrow(
      `REDIRECT:${DEFAULT_AFTER_LOGIN}`,
    );
  });
});

describe("pedido do aplicativo vencido", () => {
  const pending = `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`;

  it("quem veio do app e passou do prazo vê o aviso, não o quadro", async () => {
    request.seen = "1";
    auth.signInWithPassword.mockResolvedValue({ error: null });
    for (const next of ["", pending]) {
      await expect(login(initialFormState, form({ ...credentials, next }))).rejects.toThrow(
        "REDIRECT:/desktop/expired",
      );
    }
    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    await expect(signUp(initialFormState, form(credentials))).rejects.toThrow(
      "REDIRECT:/desktop/expired",
    );
  });

  it("outro destino pedido continua valendo", async () => {
    request.seen = "1";
    auth.signInWithPassword.mockResolvedValue({ error: null });
    await expect(login(initialFormState, form({ ...credentials, next: "/board" }))).rejects.toThrow(
      "REDIRECT:/board",
    );
  });
});

describe("logout", () => {
  it("encerra só esta sessão (o aplicativo continua logado)", async () => {
    await logout();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("signInWithProvider", () => {
  const authorize = "https://auth.example/authorize?provider=google";
  beforeEach(() =>
    auth.signInWithOAuth.mockResolvedValue({ data: { url: authorize }, error: null }),
  );

  it("volta sempre para /auth/callback e guarda o provedor e o destino em cookies", async () => {
    await expect(
      signInWithProvider(form({ provider: "google", next: "/calendar" })),
    ).rejects.toThrow(`REDIRECT:${authorize}`);
    const [{ provider, options }] = auth.signInWithOAuth.mock.calls[0]!;
    expect(provider).toBe("google");
    expect(options.redirectTo).toMatch(/\/auth\/callback$/);
    expect(options.queryParams).toEqual({ prompt: "select_account" });
    expect(jar.set).toHaveBeenCalledWith("otto-social", "google", expect.anything());
    expect(jar.set).toHaveBeenCalledWith(
      "otto-auth-next",
      "/calendar",
      expect.objectContaining({ httpOnly: true, path: "/auth" }),
    );
  });

  it("destino de fora não é guardado, e o do aplicativo fica só no cookie dele", async () => {
    for (const next of [
      "https://evil.test/",
      "//evil.test",
      `/desktop/authorize?state=${"s".repeat(43)}&code_challenge=${"c".repeat(43)}`,
    ]) {
      jar.set.mockClear();
      await expect(signInWithProvider(form({ provider: "google", next }))).rejects.toThrow(
        `REDIRECT:${authorize}`,
      );
      expect(jar.set.mock.calls.map(([name]) => name)).toEqual(["otto-social"]);
    }
  });

  it("provedor fora da lista não chama o Auth", async () => {
    await expect(signInWithProvider(form({ provider: "github" }))).rejects.toThrow(
      "REDIRECT:/login",
    );
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("falha do Auth volta para Entrar com o aviso", async () => {
    auth.signInWithOAuth.mockResolvedValueOnce({ data: { url: null }, error: { status: 500 } });
    await expect(signInWithProvider(form({ provider: "google" }))).rejects.toThrow(
      "REDIRECT:/login?error=social_failed&provider=google",
    );
  });
});

describe("pedido do aplicativo vencido", () => {
  it("quem veio do aplicativo e demorou vê o aviso em vez do quadro", async () => {
    request.seen = "1";
    auth.signInWithPassword.mockResolvedValueOnce({ error: null });
    await expect(login(initialFormState, form(credentials))).rejects.toThrow(
      "REDIRECT:/desktop/expired",
    );
  });
});

describe("createPassword", () => {
  const fields = { password: "senha-forte-1", confirmPassword: "senha-forte-1" };
  const passwords = { ...fields, account: "u1" };
  const access = (value: object) => rpc.mockResolvedValueOnce({ data: value, error: null });
  beforeEach(() => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: null });
  });

  describe.each([false, true])("com a conta logada tendo senha: %s", (hasPassword) => {
    it.each(OTHER_ACCOUNTS)("conta do formulário %s: não cria senha", async (_, account) => {
      access({ has_password: hasPassword, claude_connected: true, reset: null });
      await expect(
        createPassword(initialFormState, form({ ...fields, ...account })),
      ).resolves.toEqual({ status: "error", code: "account_changed" });
      expect(auth.updateUser).not.toHaveBeenCalled();
    });
  });

  it("sem usuário limpa a sessão, sem tentar salvar", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    await expect(createPassword(initialFormState, form(passwords))).rejects.toThrow(
      "REDIRECT:/auth/session-expired",
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("consulta o Claude antes de salvar e oferece reconectar", async () => {
    access({ has_password: false, claude_connected: true, reset: null });
    await expect(createPassword(initialFormState, form(passwords))).rejects.toThrow(
      "REDIRECT:/today?created=claude",
    );
    expect(rpc.mock.invocationCallOrder[0]!).toBeLessThan(
      auth.updateUser.mock.invocationCallOrder[0]!,
    );
  });

  it("sem Claude, só confirma", async () => {
    access({ has_password: false, claude_connected: false, reset: null });
    await expect(createPassword(initialFormState, form(passwords))).rejects.toThrow(
      "REDIRECT:/today?created=1",
    );
  });

  it("não troca a senha de quem já tem", async () => {
    access({ has_password: true, claude_connected: false, reset: null });
    await expect(createPassword(initialFormState, form(passwords))).rejects.toThrow(
      `REDIRECT:${DEFAULT_AFTER_LOGIN}`,
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("sessão encerrada no banco limpa a sessão; outra falha não salva nada", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "28000" } });
    await expect(createPassword(initialFormState, form(passwords))).rejects.toThrow(
      "REDIRECT:/auth/session-expired",
    );
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    await expect(createPassword(initialFormState, form(passwords))).resolves.toEqual({
      status: "error",
      code: "generic",
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
