import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@dino/shared";
import { getSupabaseConfig } from "@/lib/env";

/** Cliente Supabase para Client Components. Só a chave publishable; tudo sujeito a RLS. */
export function createClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
