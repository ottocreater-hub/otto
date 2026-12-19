/** Cookie curto que diz ao /auth/callback para onde ir depois da troca do código (link de reset). */
export const AUTH_NEXT_COOKIE = "dino-auth-next";

/** Destino depois de trocar a senha. O dashboard só confere `updated === "1"` e mostra um texto fixo. */
export const PASSWORD_UPDATED_PATH = "/dashboard?updated=1";
