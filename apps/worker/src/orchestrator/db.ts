import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@dino/shared";

export type Db = SupabaseClient<Database>;
export type ScanRow = Database["public"]["Tables"]["scans"]["Row"];

/**
 * Único ponto que cria o cliente com a service_role. A chave nunca sai deste objeto:
 * não vai para log, erro nem evidência. Sem sessão, sem refresh, sem persistência.
 */
export function createDb(url: string, secretKey: string): Db {
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-client-info": "dino-orchestrator" } },
  });
}
