"use server";

import { headers } from "next/headers";
import type { FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/supabase/server";
import { waitlistGlobalLimiter, waitlistIpLimiter } from "./limits";
import { handleJoinWaitlist } from "./join";

/** Server action da lista de espera (funciona sem JavaScript). Resposta sempre igual em caso de sucesso. */
export async function joinWaitlist(_prev: FormState, formData: FormData): Promise<FormState> {
  return handleJoinWaitlist(formData, {
    headers: await headers(),
    ipLimiter: waitlistIpLimiter,
    globalLimiter: waitlistGlobalLimiter,
    rpc: async (email, locale) => {
      const supabase = await createClient();
      const { error } = await supabase.rpc("join_waitlist", {
        p_email: email,
        ...(locale ? { p_locale: locale } : {}),
      });
      return { error: error ? { code: error.code } : null };
    },
  });
}
