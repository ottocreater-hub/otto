"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * O aviso da junção foi visto pela conta `account`, a que o tinha na tela: outra não perde o dela. Se falhar, ele
 * volta na próxima visita: nada a mostrar.
 */
export async function dismissAccessReset(account: string): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user?.id !== account) return;
  await supabase.rpc("dismiss_access_reset");
}
