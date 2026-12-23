/**
 * Comandos do menu do aplicativo de computador. Ele só avisa o nome (`window.dispatchEvent`), sem dados. Qualquer script
 * da página pode disparar o mesmo evento: por isso cada comando faz só o que um clique faria (abrir a busca, abrir o
 * formulário de cartão novo ou trocar de tela). Nunca salva, apaga, envia nem sai da conta.
 */
const SCREENS = {
  "otto:today": "/today",
  "otto:board": "/board",
  "otto:calendar": "/calendar",
} as const;

export type ScreenHref = (typeof SCREENS)[keyof typeof SCREENS];

export type DesktopActions = {
  /** Com um diálogo na tela, nenhum comando faz nada. */
  hasDialog: () => boolean;
  search: () => void;
  newCard: () => void;
  goTo: (href: ScreenHref) => void;
};

/** Passa a escutar os comandos e devolve a função que para de escutar. */
export function listenDesktopCommands(target: EventTarget, actions: DesktopActions): () => void {
  const commands: Record<string, () => void> = {
    "otto:search": () => actions.search(),
    "otto:new-card": () => actions.newCard(),
  };
  for (const [name, href] of Object.entries(SCREENS)) commands[name] = () => actions.goTo(href);

  const onCommand = (event: Event) => {
    if (!actions.hasDialog()) commands[event.type]?.();
  };
  for (const name of Object.keys(commands)) target.addEventListener(name, onCommand);
  return () => {
    for (const name of Object.keys(commands)) target.removeEventListener(name, onCommand);
  };
}
