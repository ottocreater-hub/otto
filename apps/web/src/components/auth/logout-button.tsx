"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";

/**
 * Encerra a sessão no servidor e faz navegação COMPLETA para /login.
 * Não usar router.push: o router do cliente guarda shells com dados da sessão anterior.
 */
export function useLogout() {
  const [isPending, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      try {
        await logout();
      } finally {
        // Navegação completa de propósito (decisão da Helena, plano 7.2): router.push manteria o cache do router.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      }
    });
  return { run, isPending };
}

export function LogoutButton() {
  const t = useTranslations("auth.logout");
  const { run, isPending } = useLogout();
  return (
    <Button variant="outline" size="sm" disabled={isPending} onClick={run}>
      {isPending ? t("pending") : t("button")}
    </Button>
  );
}
