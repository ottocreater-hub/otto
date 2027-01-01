import { fetchAuthSettings } from "@/lib/auth/auth-settings";

/**
 * O e-mail de conta (confirmação, recuperação de senha) está ligado? Sem variável própria: lê a
 * configuração pública do Auth. Com "Confirm email" desligado (`mailer_autoconfirm`), o projeto
 * opera sem enviar e-mail. Na dúvida (falha ou resposta estranha), `true`: respostas neutras.
 */
export async function isEmailDeliveryOn(): Promise<boolean> {
  const settings = await fetchAuthSettings();
  return settings?.mailer_autoconfirm !== true;
}
