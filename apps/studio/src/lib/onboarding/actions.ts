"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requestLocale } from "@/lib/auth/locale";
import { SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { PLATFORMS } from "@/lib/cards/model";
import { createClient } from "@/lib/supabase/server";
import { exampleCards, resolveToday, START_CHOICES, START_DESTINATION } from "./rules";

/** `otherAccount`: a sessão já é de outra conta e nada foi gravado. */
export type WelcomeState = { error: boolean; otherAccount?: true };

const WelcomeInput = z.object({
  start: z.enum(START_CHOICES),
  platforms: z.array(z.enum(PLATFORMS)).max(PLATFORMS.length),
});

/**
 * Conclui as boas-vindas: cria os exemplos (se pedidos), grava a preferência e leva ao destino.
 * Os cartões são gravados com a sessão do usuário (RLS). Duplo envio não duplica: os exemplos só
 * entram numa conta sem cartões, num único insert. `account` é a conta que abriu a tela: outra não grava nada.
 */
export async function finishOnboarding(
  _prev: WelcomeState,
  formData: FormData,
): Promise<WelcomeState> {
  const parsed = WelcomeInput.safeParse({
    start: formData.get("start"),
    platforms: formData.getAll("platform"),
  });
  if (!parsed.success) return { error: true };
  const { start } = parsed.data;
  const platforms = [...new Set(parsed.data.platforms)];

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(SESSION_EXPIRED_PATH);
  if (formData.get("account") !== data.user.id) return { error: false, otherAccount: true };

  if (start === "examples") {
    const { count, error } = await supabase
      .from("content_cards")
      .select("id", { count: "exact", head: true });
    if (error || count === null) return { error: true };
    if (count === 0) {
      const t = await getTranslations({
        locale: await requestLocale(),
        namespace: "studio.onboarding.example",
      });
      const rows = exampleCards(
        platforms,
        resolveToday(formData.get("today")),
        [
          { title: t("title1"), hook: t("hook1") },
          { title: t("title2"), hook: t("hook2") },
          { title: t("title3"), hook: t("hook3") },
        ],
        t("note"),
      );
      const inserted = await supabase.from("content_cards").insert(rows);
      if (inserted.error) return { error: true };
    }
  }

  const saved = await supabase.auth.updateUser({
    data: { onboarded_at: new Date().toISOString(), platforms },
  });
  // Se a preferência não foi gravada, `/today` mandaria de volta para cá: "Pular" cai no quadro.
  redirect(saved.error && start === "skip" ? "/board" : START_DESTINATION[start]);
}

/** Dispensa (ou encerra) a lista "Primeiros passos" da conta `account`, a que a está vendo. */
export async function dismissChecklist(account: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user || data.user.id !== account) return { ok: false };
  const { error } = await supabase.auth.updateUser({
    data: { checklist_dismissed_at: new Date().toISOString() },
  });
  return { ok: !error };
}
