/** Com o envio de e-mail desligado não há formulário, mas quem entra com o Google continua sendo avisado. */
import type { ReactElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "./page";

const auth = vi.hoisted(() => ({ external: {} as Record<string, boolean> }));
const translate = vi.hoisted(() => () => (key: string) => key);

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next-intl", () => ({ useTranslations: translate }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => translate() }));
vi.mock("@/i18n/server", () => ({ resolveLocale: async () => "pt-BR", pageTitle: vi.fn() }));
vi.mock("@/lib/auth/actions", () => ({ requestPasswordReset: vi.fn() }));
vi.mock("@/lib/auth/auth-settings", () => ({
  fetchAuthSettings: async () => ({ mailer_autoconfirm: true, external: auth.external }),
}));
vi.mock("@/components/brand/otto-mascot", () => ({ OttoMascot: () => null }));

async function screen(): Promise<string> {
  const element: ReactElement = await ForgotPasswordPage({
    params: Promise.resolve({ locale: "pt" }),
    searchParams: Promise.resolve({}),
  });
  const stream = await renderToReadableStream(element);
  await stream.allReady;
  return new Response(stream).text();
}

describe("esqueci a senha sem envio de e-mail", () => {
  it("com o Google ligado, lembra que não precisa de senha", async () => {
    auth.external = { google: true };
    const page = await screen();
    expect(page).toContain("reset_unavailable");
    expect(page).toContain("forgotNote");
    expect(page).not.toContain('name="email"');
  });

  it("sem o Google, só o aviso, mesmo com outro provedor ligado no Auth", async () => {
    auth.external = { github: true };
    const page = await screen();
    expect(page).toContain("reset_unavailable");
    expect(page).not.toContain("forgotNote");
  });
});
