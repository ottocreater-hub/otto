import { getSupabaseConfig } from "@/lib/env";

/**
 * O e-mail de conta (confirmação, recuperação de senha) está ligado? Sem variável própria: lê a
 * configuração pública do Auth. Com "Confirm email" desligado (`mailer_autoconfirm`), o projeto
 * opera sem enviar e-mail. Na dúvida (falha ou resposta estranha), `true`: respostas neutras.
 */
export async function isEmailDeliveryOn(): Promise<boolean> {
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return true;
    const settings = (await response.json()) as { mailer_autoconfirm?: unknown };
    return settings.mailer_autoconfirm !== true;
  } catch {
    return true;
  }
}
