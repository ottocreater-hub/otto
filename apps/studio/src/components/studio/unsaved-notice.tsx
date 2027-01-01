"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useCardUrl } from "@/components/studio/card-url";
import { useCards } from "@/components/studio/cards-provider";
import { sessionWatch } from "@/lib/auth/session-gone";

/** O título entra na frase do aviso; longo demais, empurraria o final, que é o que explica o problema. */
const TITLE_MAX = 40;
function short(title: string): string {
  const chars = Array.from(title);
  return chars.length > TITLE_MAX ? `${chars.slice(0, TITLE_MAX).join("").trimEnd()}…` : title;
}

/**
 * Aviso que fica na tela enquanto um cartão **fechado** tem texto que não salvou ou uma versão para escolher.
 * Com um cartão aberto, some: a ficha já mostra o estado dela.
 */
export function UnsavedNotice() {
  const t = useTranslations("studio");
  const { cards, saves } = useCards();
  const { open, current } = useCardUrl();
  const pathname = usePathname();
  /** Cartão -> o aviso dele na tela. */
  const shown = useRef(new Map<string, { toast: string; text: string }>());
  const count = useRef(0);
  const openRef = useRef(open);
  // Com a sessão encerrada o aviso é outro (session-gone-notice): "ele continua tentando" não vale.
  const gone = useSyncExternalStore(sessionWatch.subscribe, sessionWatch.gone, () => false);

  useEffect(() => {
    openRef.current = open;
    const stuck = new Set<string>();
    for (const [id, save] of current || gone ? [] : saves) {
      if (!save.stuck || pathname === `/cards/${id}`) continue;
      stuck.add(id);
      const title = short(cards.find((c) => c.id === id)?.title || t("card.noTitle"));
      const conflict = Object.keys(save.theirs).length > 0;
      const message = t(conflict ? "unsaved.conflict" : "unsaved.failed", { title });
      const old = shown.current.get(id);
      if (old?.text === message) continue;
      // Id novo a cada aparição: o sonner ignora um id que acabou de fechar.
      const toastId = old?.toast ?? `unsaved-${id}-${++count.current}`;
      shown.current.set(id, { toast: toastId, text: message });
      toast.warning(message, {
        id: toastId,
        description: t(conflict ? "unsaved.conflictBody" : "unsaved.failedBody"),
        // Ver globals.css: no celular o aviso fixo não pode tampar a barra nem o botão "Novo".
        className: "unsaved-toast",
        duration: Infinity,
        dismissible: false,
        action: {
          label: t("unsaved.open"),
          onClick: (event) => {
            event.preventDefault();
            openRef.current(id, undefined, { here: true });
          },
        },
      });
    }
    for (const [id, notice] of shown.current) {
      if (stuck.has(id)) continue;
      toast.dismiss(notice.toast);
      shown.current.delete(id);
    }
  }, [cards, saves, current, pathname, open, gone, t]);

  // Saiu do app (ou da conta): os avisos vão junto.
  useEffect(() => {
    const notices = shown.current;
    return () => {
      for (const notice of notices.values()) toast.dismiss(notice.toast);
      notices.clear();
    };
  }, []);

  return null;
}
