import "server-only";

import { createClient } from "@/lib/supabase/server";
import { readPrefs, shouldShowWelcome } from "./rules";

/**
 * Esta conta deve ver as boas-vindas? Lê o usuário e, só se ele ainda não concluiu, conta os cartões
 * (o RLS limita à própria conta). Em qualquer falha responde `false`: nunca prende ninguém fora do app.
 */
export async function needsWelcome(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return false;
  const prefs = readPrefs(data.user.user_metadata);
  if (prefs.onboardedAt !== null) return false;
  const { count, error } = await supabase
    .from("content_cards")
    .select("id", { count: "exact", head: true });
  return shouldShowWelcome(prefs, error ? null : count);
}
