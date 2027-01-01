"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";
import { sessionWatch } from "@/lib/auth/session-gone";

/**
 * Depois de trocar ou criar a senha o servidor redireciona para /today?updated=1 ou /today?created=1|claude.
 * Só esses valores contam e o texto é fixo: o parâmetro nunca é refletido na tela.
 * Mostra o toast uma vez e limpa a query.
 */
export function PasswordUpdatedToast() {
  const t = useTranslations("app.passwordUpdated");
  const tCreated = useTranslations("app.passwordCreated");
  const params = useSearchParams();
  const router = useRouter();
  const updated = params.get("updated") === "1";
  const value = params.get("created");
  const created = value === "1" || value === "claude" ? value : null;

  useEffect(() => {
    if (!updated && !created) return;
    if (created) {
      toast.success(
        tCreated("message"),
        created === "claude"
          ? {
              action: {
                label: tCreated("connect"),
                onClick: () => {
                  if (!sessionWatch.hold()) router.push("/connect");
                },
              },
            }
          : undefined,
      );
    } else {
      toast.success(t("message"));
    }
    router.replace("/today", { scroll: false });
  }, [updated, created, router, t, tCreated]);

  return null;
}
