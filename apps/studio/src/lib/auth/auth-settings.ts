import { cache } from "react";
import { getSupabaseConfig } from "@/lib/env";

/**
 * Configuração pública do Auth (a mesma que o navegador pode ler). `null` quando não dá para saber.
 * O `cache` do React vale só dentro de um pedido: uma página busca uma vez, e o próximo pedido busca de novo.
 */
export const fetchAuthSettings = cache(async (): Promise<Record<string, unknown> | null> => {
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    return ((await response.json()) as Record<string, unknown> | null) ?? null;
  } catch {
    return null;
  }
});
