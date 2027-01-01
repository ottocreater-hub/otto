"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { logout } from "@/lib/auth/actions";
import { forgetCardSaves, saveBeforeLogout } from "@/lib/cards/card-saves";
import { sessionWatch } from "@/lib/auth/session-gone";

async function leave() {
  // Saída pedida aqui: não é "sessão encerrada".
  sessionWatch.leaving();
  // Antes de encerrar: o que ainda não salvou não pode seguir para a próxima conta.
  forgetCardSaves();
  try {
    await logout();
  } finally {
    // Navegação completa de propósito (decisão da Helena, plano 7.2): router.push manteria o cache do router.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
}

/**
 * Encerra a sessão no servidor e faz navegação COMPLETA para /login.
 * Não usar router.push: o router do cliente guarda shells com dados da sessão anterior.
 *
 * Com texto sem salvar, tenta gravar antes; se não der, `asking` fica `true` e a pessoa decide (`LogoutDialog`).
 */
export function useLogout({ onAsk }: { onAsk?: () => void } = {}) {
  const [isPending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const run = () =>
    startTransition(async () => {
      // Sessão encerrada com texto pendente: não há como salvar, a pessoa decide se sai sem ele.
      if (!sessionWatch.hold() && (await saveBeforeLogout())) return leave();
      onAsk?.();
      setAsking(true);
    });
  const stay = () => setAsking(false);
  const discard = () => {
    setAsking(false);
    startTransition(leave);
  };
  return { run, isPending, asking, stay, discard };
}

export function LogoutDialog({
  asking,
  stay,
  discard,
}: Pick<ReturnType<typeof useLogout>, "asking" | "stay" | "discard">) {
  const t = useTranslations("app.userMenu.unsaved");
  return (
    <AlertDialog open={asking} onOpenChange={(open) => !open && stay()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("stay")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={discard}>
            {t("leave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
