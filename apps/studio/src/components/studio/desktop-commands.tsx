"use client";

import { useEffect } from "react";
import { useCardUrl } from "@/components/studio/card-url";
import { useOpenSearch } from "@/components/studio/search";
import { listenDesktopCommands } from "@/lib/desktop/commands";

/** Diálogo na tela, contando o que ainda está fechando: assim o mesmo toque não fecha e reabre a busca. */
function hasDialog(): boolean {
  const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
  return [...dialogs].some((dialog) => dialog.getClientRects().length > 0);
}

/** Liga os comandos do menu do aplicativo à busca, ao cartão novo e aos links da barra lateral. */
export function DesktopCommands() {
  const search = useOpenSearch();
  const { open } = useCardUrl();

  useEffect(
    () =>
      listenDesktopCommands(window, {
        hasDialog,
        search,
        newCard: () => open("new"),
        // O mesmo clique do link da barra lateral, com o mesmo cuidado com o texto ainda não salvo.
        goTo: (href) => document.querySelector<HTMLElement>(`aside a[data-nav="${href}"]`)?.click(),
      }),
    [search, open],
  );

  return null;
}
