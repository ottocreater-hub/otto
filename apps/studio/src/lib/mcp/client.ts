import { createClient } from "@supabase/supabase-js";
import type { Database } from "@dino/shared";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Cliente Supabase SEM sessão, com a chave publishable (papel `anon`). A credencial é o token pessoal, validado
 * dentro das funções `mcp_*` do banco (security definer). Sem cookies, sem refresh, sem service role.
 */
export function createMcpClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
