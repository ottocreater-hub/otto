import { WaitlistSchema } from "@dino/shared/schemas";
import { logApiError } from "@/lib/api/log";
import type { RateLimiter } from "@/lib/api/rate-limit";
import { firstFieldErrors, type FormState } from "@/lib/auth/form-state";
import { isLocale, type Locale } from "@/i18n/locales";
import { clientIp } from "./client-ip";
import { WAITLIST_HONEYPOT_FIELD, WAITLIST_INVALID_EMAIL_PG_CODE } from "./constants";

export type JoinWaitlistDeps = {
  headers: Headers;
  /** 5 pedidos por IP a cada 10 min. */
  ipLimiter: RateLimiter;
  /** 60 pedidos por minuto no total: o IP pode ser forjado, então o teto global é a barreira real. */
  globalLimiter: RateLimiter;
  /** Chama `join_waitlist` no banco com a chave pública. Nunca recebe segredo. */
  rpc: (email: string, locale: Locale | null) => Promise<{ error: { code?: string } | null }>;
  /** Cabeçalho confiável do IP (padrão: env `DINO_TRUSTED_IP_HEADER`). */
  trustedIpHeader?: string;
};

const SUCCESS: FormState = { status: "success" };

/**
 * Entrada na lista de espera. Ordem fixa: isca → formato → limite por IP → limite global → banco.
 * A resposta de sucesso é idêntica em todos os casos (nada revela o que existe no banco) e o e-mail
 * nunca vai para log, URL nem mensagem de erro. Os erros de mensagem saem como CÓDIGO (`FormState.code`), sem
 * frase: a UI escolhe o texto no idioma da pessoa. O erro de campo também é um código (`fieldErrors.email`).
 */
export async function handleJoinWaitlist(
  formData: FormData,
  deps: JoinWaitlistDeps,
): Promise<FormState> {
  // Isca preenchida: finge sucesso e não grava nada.
  const honeypot = formData.get(WAITLIST_HONEYPOT_FIELD);
  if (typeof honeypot === "string" && honeypot.length > 0) return { ...SUCCESS };

  const rawEmail = formData.get("email");
  const raw = typeof rawEmail === "string" ? rawEmail : "";
  const parsed = WaitlistSchema.safeParse({ email: raw });
  if (!parsed.success) {
    return { status: "error", fieldErrors: firstFieldErrors(parsed.error.issues), email: raw };
  }
  const email = parsed.data.email;

  const ip = clientIp(deps.headers, deps.trustedIpHeader);
  if (!deps.ipLimiter.check(ip).ok || !deps.globalLimiter.check("global").ok) {
    return { status: "error", code: "rate_limited", email };
  }

  // Idioma da página no momento do pedido (campo escondido). Fora da lista de idiomas vira null.
  const rawLocale = formData.get("locale");
  const locale = typeof rawLocale === "string" && isLocale(rawLocale) ? rawLocale : null;

  try {
    const { error } = await deps.rpc(email, locale);
    if (error) {
      if (error.code === WAITLIST_INVALID_EMAIL_PG_CODE) {
        return {
          status: "error",
          fieldErrors: { email: "invalid_email" },
          email,
        };
      }
      logApiError("waitlist", "rpc_failed", error.code);
      return { status: "error", code: "waitlist_failed", email };
    }
  } catch {
    logApiError("waitlist", "rpc_threw");
    return { status: "error", code: "waitlist_failed", email };
  }

  return { ...SUCCESS };
}
