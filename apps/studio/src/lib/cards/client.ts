import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Cliente do navegador para as tabelas de criadores (`content_cards`, `api_tokens`).
 * Sem tipo gerado ainda para elas: o acesso é validado por RLS no banco e por `model.ts` aqui.
 * Só a chave publishable; a sessão do usuário vem dos cookies.
 */
let client: ReturnType<typeof createBrowserClient> | null = null;

export function getCardsClient() {
  if (!client) {
    const { url, publishableKey } = getSupabaseConfig();
    client = createBrowserClient(url, publishableKey);
  }
  return client;
}
