import { isSearchShortcut } from "@/lib/search/results";

/**
 * Há um diálogo, painel, menu ou lista aberta na tela? Com `closing: false`, o que já está fechando não conta.
 * Os menus do app contam também o que fecha: assim o mesmo toque não fecha e reabre a busca.
 */
export function hasDialog(
  root: Pick<Document, "querySelectorAll">,
  { closing = true }: { closing?: boolean } = {},
): boolean {
  const dialogs = root.querySelectorAll(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
  );
  return [...dialogs].some(
    (dialog) =>
      dialog.getClientRects().length > 0 &&
      (closing || dialog.getAttribute("data-state") !== "closed"),
  );
}

/**
 * Atalho da busca (⌘K / Ctrl K). Com outro diálogo, painel, menu ou lista aberta não faz nada: a busca abriria por cima
 * e a escolha trocaria o formulário, perdendo o que foi digitado. Com a própria busca aberta, fecha. Devolve quem para de escutar.
 */
export function listenSearchShortcut(
  target: EventTarget,
  root: Pick<Document, "querySelectorAll">,
  { mac, open, show, close }: { mac: () => boolean; open: boolean; show(): void; close(): void },
): () => void {
  const onKeyDown = (raw: Event) => {
    const event = raw as KeyboardEvent;
    if (!isSearchShortcut(event, mac())) return;
    // Também quando ignora: no navegador Ctrl K iria para a barra de endereço, e no app para o menu.
    event.preventDefault();
    if (event.repeat) return;
    if (open) close();
    else if (!hasDialog(root, { closing: false })) show();
  };
  target.addEventListener("keydown", onKeyDown, true);
  return () => target.removeEventListener("keydown", onKeyDown, true);
}
