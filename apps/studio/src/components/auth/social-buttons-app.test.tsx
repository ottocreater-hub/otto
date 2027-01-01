/**
 * A janela do aplicativo nunca mostra o botão do Google: a ida ao provedor abriria o navegador do
 * computador, sem o cookie do PKCE. Lá ficam só "Entrar pelo navegador" e e-mail e senha.
 * Renderiza as telas Entrar e Criar conta no servidor, com o botão de verdade.
 */
import type { ReactElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/[locale]/(auth)/login/page";
import SignUpPage from "@/app/[locale]/(auth)/signup/page";
import { LoginForm } from "./login-form";

const request = vi.hoisted(() => ({ userAgent: "", google: true }));
const translate = vi.hoisted(() => () => {
  const t = (key: string) => key;
  t.rich = (key: string) => key;
  return t;
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": request.userAgent }),
}));
vi.mock("next/font/google", () => ({ Google_Sans: () => ({ className: "font" }) }));
vi.mock("next-intl", () => ({ useTranslations: translate }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => translate() }));
vi.mock("@/i18n/server", () => ({ resolveLocale: async () => "pt-BR", pageTitle: vi.fn() }));
vi.mock("@/lib/auth/actions", () => ({
  login: vi.fn(),
  signUp: vi.fn(),
  signInWithProvider: vi.fn(),
}));
// GitHub ligado de propósito: o site só oferece o Google.
vi.mock("@/lib/auth/auth-settings", () => ({
  fetchAuthSettings: async () => ({ external: { google: request.google, github: true } }),
}));
vi.mock("@/lib/auth/email-delivery", () => ({ isEmailDeliveryOn: async () => true }));
vi.mock("@/components/auth/privacy-note", () => ({ PrivacyNote: () => null }));
vi.mock("@/components/brand/otto-mascot", () => ({ OttoMascot: () => null }));

const BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
const APP = [
  ["Mac", `${BROWSER} OttoDesktop/0.2.0`],
  ["Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) OttoDesktop/0.3.0"],
  ["outro sistema", "Mozilla/5.0 (X11; Linux x86_64) OttoDesktop/0.3.0"],
] as const;

const BRAND = /value="(google|github)"|\/brand\/(google|github)/;

async function html(element: ReactElement): Promise<string> {
  const stream = await renderToReadableStream(element);
  await stream.allReady;
  return new Response(stream).text();
}

const SCREENS = {
  entrar: () =>
    LoginPage({
      params: Promise.resolve({ locale: "pt" }),
      searchParams: Promise.resolve({}),
    }),
  "criar conta": () =>
    SignUpPage({ params: Promise.resolve({ locale: "pt" }), searchParams: Promise.resolve({}) }),
};

describe.each(Object.entries(SCREENS))("%s", (_name, screen) => {
  it("no navegador mostra o botão do Google, e só ele", async () => {
    request.userAgent = BROWSER;
    const page = await html(await screen());
    expect(page).toContain('value="google"');
    expect(page).not.toContain("github");
  });

  it.each(APP)("na janela do aplicativo (%s) não mostra nenhum", async (_system, userAgent) => {
    request.userAgent = userAgent;
    const page = await html(await screen());
    expect(page).not.toMatch(BRAND);
    // A tela renderizou de verdade: o e-mail e senha, ou o botão que abre o navegador, está lá.
    expect(page).toMatch(/name="password"|href="\/desktop\/login"/);
  });
});

describe("frase do aplicativo: Google ou e-mail, no navegador", () => {
  afterEach(() => {
    request.google = true;
  });

  it.each(APP)("aparece com o Google ligado (%s)", async (_system, userAgent) => {
    request.userAgent = userAgent;
    expect(await html(await SCREENS.entrar())).toContain("appHint");
  });

  it.each(APP)("some com o Google desligado (%s)", async (_system, userAgent) => {
    request.userAgent = userAgent;
    request.google = false;
    expect(await html(await SCREENS.entrar())).not.toContain("appHint");
  });

  it("não aparece no navegador", async () => {
    request.userAgent = BROWSER;
    expect(await html(await SCREENS.entrar())).not.toContain("appHint");
  });
});

describe("e-mail e senha abertos dentro do aplicativo", () => {
  it("o formulário não traz botão de marca", async () => {
    const form = await html(<LoginForm canRecover social autoFocus />);
    expect(form).toContain('name="password"');
    expect(form).not.toMatch(BRAND);
  });
});
