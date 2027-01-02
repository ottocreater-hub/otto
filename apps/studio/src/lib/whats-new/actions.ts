"use server";

import { createClient } from "@/lib/supabase/server";
import { advancesSeen, isEntryId, readSeen } from "@/lib/whats-new/rules";

/**
 * "Já vi" das novidades, na conta. O `id` vem do navegador: só vale um que existe na lista. Lê a conta de novo
 * antes de gravar, para uma aba atrasada não desfazer o que outra já marcou.
 */
export async function markWhatsNewSeen(id: unknown): Promise<{ ok: boolean }> {
  if (!isEntryId(id)) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false };
  if (!advancesSeen(id, readSeen(data.user.user_metadata))) return { ok: true };
  const { error } = await supabase.auth.updateUser({ data: { whats_new_seen: id } });
  return { ok: !error };
}
