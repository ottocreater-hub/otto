/**
 * Variáveis públicas (NEXT_PUBLIC_*). Cada uma é lida com acesso estático a `process.env.X`
 * para o Next substituir o valor no bundle do browser. Nenhum segredo passa por aqui.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

export function getSupabaseConfig(): { url: string; publishableKey: string } {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
        "Copy apps/studio/.env.example to apps/studio/.env.local.",
    );
  }
  return { url: SUPABASE_URL, publishableKey: SUPABASE_PUBLISHABLE_KEY };
}

/** Base dos redirects de auth (confirmação de e-mail, reset de senha), sem barra final. */
export function getSiteUrl(): string {
  // Variável vazia ("NEXT_PUBLIC_SITE_URL=") conta como ausente: `new URL("")` lançaria "Invalid URL".
  return (SITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}
