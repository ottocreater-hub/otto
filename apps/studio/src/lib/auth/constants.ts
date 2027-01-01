/** Cookie curto que diz ao /auth/callback para onde ir depois da troca do código (link de reset). */
export const AUTH_NEXT_COOKIE = "otto-auth-next";

export function authNextCookie() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/auth",
    maxAge: 15 * 60,
  };
}

/** Destino depois de trocar a senha. O dashboard só confere `updated === "1"` e mostra um texto fixo. */
export const PASSWORD_UPDATED_PATH = "/today?updated=1";

/** Depois de "Criar senha"; o segundo oferece conectar o Claude de novo (ele estava em uso). */
export const PASSWORD_CREATED_PATH = "/today?created=1";
export const PASSWORD_CREATED_CLAUDE_PATH = "/today?created=claude";
