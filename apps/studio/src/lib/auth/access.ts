/** Resposta de `account_access()` (senha, aviso da junção e Claude). Contrato do banco, leva D. */
import { asSocialProvider, type SocialProvider } from "@/lib/auth/social";

export type AccountAccess = {
  hasPassword: boolean;
  claudeConnected: boolean;
  reset: { provider: SocialProvider; claude: boolean } | null;
};

/** Qualquer coisa fora do formato vira `null`: a tela segue sem "Criar senha" e sem aviso. */
export function parseAccountAccess(value: unknown): AccountAccess | null {
  const data = value as Record<string, unknown> | null;
  if (!data || typeof data.has_password !== "boolean") return null;
  const reset = data.reset as Record<string, unknown> | null | undefined;
  const provider = asSocialProvider(reset?.provider);
  return {
    hasPassword: data.has_password,
    claudeConnected: data.claude_connected === true,
    reset: provider ? { provider, claude: reset?.claude === true } : null,
  };
}

/** O Auth ainda aceita o token, mas o banco já encerrou a sessão (saiu, trocou a senha, junção). */
export const SESSION_GONE_CODE = "28000";
