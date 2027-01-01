/**
 * Entrar com o Google: se ele está ligado e o que fazer com a volta dele.
 * Nada aqui guarda nem mostra e-mail, código ou token.
 */
import { fetchAuthSettings } from "@/lib/auth/auth-settings";

export const SOCIAL_PROVIDERS = ["google"] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

export function asSocialProvider(value: unknown): SocialProvider | null {
  return SOCIAL_PROVIDERS.find((provider) => provider === value) ?? null;
}

/** Cookie curto com o provedor do clique: o erro que o Auth devolve não diz de qual botão ele veio. */
export const SOCIAL_COOKIE = "otto-social";

export function socialCookie() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    // Raiz, e não /auth: um pedido vencido pode voltar pela página inicial.
    path: "/",
    maxAge: 60 * 60,
  };
}

/**
 * Só mostra o botão do provedor que o Supabase diz estar ligado (`external.<provedor>` em /auth/v1/settings, o mesmo
 * interruptor do painel). Na dúvida, nenhum: melhor faltar o botão do que ele levar a um erro.
 */
export async function enabledSocialProviders(): Promise<SocialProvider[]> {
  const external = (await fetchAuthSettings())?.external as Record<string, unknown> | undefined;
  return SOCIAL_PROVIDERS.filter((provider) => external?.[provider] === true);
}

/** O que a tela Entrar mostra quando a volta não dá em sessão (`?error=`). */
export type LoginError =
  "link_expired" | "beta_closed" | "social_cancelled" | "social_refused" | "social_failed";

/**
 * Traduz o erro que o Auth põe no endereço de volta. A ordem importa: cancelar e beta fechado chegam os dois como
 * `access_denied`; só o segundo traz `signup_not_allowed`.
 */
export function loginErrorFor(
  params: URLSearchParams,
  provider: SocialProvider | null,
): { error: LoginError; provider?: SocialProvider } {
  const error = params.get("error");
  const code = params.get("error_code") ?? "";
  const description = params.get("error_description") ?? "";
  // Sem erro nenhum, ou link de e-mail vencido: não é a volta de um provedor.
  if (!error || code === "otp_expired") return { error: "link_expired" };
  if (error === "access_denied" && description === "signup_not_allowed") {
    return { error: "beta_closed" };
  }
  if (!provider) return { error: "link_expired" };
  if (code === "unexpected_failure" && description === "Error creating identity") {
    return { error: "social_refused", provider };
  }
  if (error === "access_denied" && !code) return { error: "social_cancelled", provider };
  return { error: "social_failed", provider };
}
