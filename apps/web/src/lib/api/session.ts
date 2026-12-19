import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@dino/shared";

export type DinoClient = SupabaseClient<Database>;

/** Cria o client do usuário (chave publishable + cookies de sessão, tudo sob RLS). */
export type CreateClient = () => Promise<DinoClient>;

export type SessionResult = { ok: true; userId: string } | { ok: false };

/** `getUser` valida o token no servidor do Auth; nunca confiar só no cookie. */
export async function requireUser(supabase: DinoClient): Promise<SessionResult> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return { ok: false };
    return { ok: true, userId: data.user.id };
  } catch {
    return { ok: false };
  }
}
