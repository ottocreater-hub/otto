import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@dino/shared";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa só a chave publishable: tudo passa por RLS. `cookies()` precisa ser lido
 * dentro de <Suspense> (Cache Components). Nunca importar em Client Components.
 */
export async function createClient() {
  // O supabase-js lê Date.now() (validade do token). `io()` garante que isso rode só em request time,
  // nunca durante o prerender do Cache Components.
  await io();
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseConfig();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Chamado de um Server Component: não dá para gravar cookies aqui.
          // O refresh de sessão acontece no src/proxy.ts.
        }
      },
    },
  });
}
