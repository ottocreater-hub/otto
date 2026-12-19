"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Depois de trocar a senha o servidor redireciona para /dashboard?updated=1.
 * Só `updated === "1"` conta e o texto é fixo: o parâmetro nunca é refletido na tela.
 * Mostra o toast uma vez e limpa a query.
 */
export function PasswordUpdatedToast() {
  const t = useTranslations("app.passwordUpdated");
  const params = useSearchParams();
  const router = useRouter();
  const updated = params.get("updated") === "1";

  useEffect(() => {
    if (!updated) return;
    toast.success(t("message"));
    router.replace("/dashboard", { scroll: false });
  }, [updated, router, t]);

  return null;
}
