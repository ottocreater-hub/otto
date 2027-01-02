/** Para onde o foco vai quando um aviso some e leva junto o botão em que a pessoa estava. */

/** O primeiro que está de fato na tela: telas já visitadas continuam no DOM, escondidas. */
export function focusVisible(...selectors: string[]): boolean {
  for (const selector of selectors) {
    const target = [...document.querySelectorAll<HTMLElement>(selector)].find(
      (element) => element.getClientRects().length > 0,
    );
    if (!target) continue;
    // Títulos não recebem foco sozinhos.
    if (!target.matches("a[href], button, [tabindex]")) target.setAttribute("tabindex", "-1");
    target.focus();
    return true;
  }
  return false;
}

export const focusScreenTitle = () => focusVisible("h1");

/** Devolve o foco a quem abriu a janela; se ele sumiu, ao botão "Como instalar" ou ao título da tela. */
export function returnFocus(opener: HTMLElement | null) {
  if (opener?.isConnected && opener.getClientRects().length > 0) opener.focus();
  else if (!focusVisible("[data-update-how]")) focusScreenTitle();
}
