"use server";

import { createClient } from "@/lib/supabase/server";

/** O aviso da junção foi visto. Se falhar, ele volta na próxima visita: nada a mostrar. */
export async function dismissAccessReset(): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("dismiss_access_reset");
}
