"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { LockIcon, MonitorIcon, PlugIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dismissAccessReset } from "@/lib/auth/access-actions";
import type { AccountAccess } from "@/lib/auth/access";
import { sessionWatch } from "@/lib/auth/session-gone";

const bold = (chunks: ReactNode) => <strong className="font-semibold">{chunks}</strong>;

/**
 * Aviso de uma vez só: o Google entrou em uma conta que tinha senha, e as entradas antigas foram
 * desligadas. Botões, X e Esc apagam a marca; clicar fora não fecha.
 */
export function AccessResetDialog({
  account,
  reset,
}: {
  account: string;
  reset: NonNullable<AccountAccess["reset"]>;
}) {
  const t = useTranslations("studio.accessReset");
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const provider = "Google";

  function close() {
    setOpen(false);
    // Se apagar falhar, o diálogo fecha do mesmo jeito e volta na próxima visita.
    void dismissAccessReset(account).catch(() => {});
  }

  const items = [
    { key: "password" as const, Icon: LockIcon },
    { key: "devices" as const, Icon: MonitorIcon },
    ...(reset.claude ? [{ key: "claude" as const, Icon: PlugIcon }] : []),
  ];

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? null : close())}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        // O foco fica no diálogo, não em "Agora não": o anel no botão secundário o fazia parecer o principal.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 text-balance">{t("title", { provider })}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm leading-5">
          <p>{t("why")}</p>
          <ul className="flex flex-col gap-2.5">
            {items.map(({ key, Icon }) => (
              <li key={key} className="flex gap-2.5">
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{t.rich(key, { provider, b: bold })}</span>
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter>
          {reset.claude ? (
            <>
              <Button type="button" variant="ghost" onClick={close}>
                {t("later")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  close();
                  if (!sessionWatch.hold()) router.push("/connect");
                }}
              >
                {t("connect")}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={close}>
              {t("done")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
