import type { MenuItemConstructorOptions } from "electron";
import type { Strings } from "./i18n";
import { isSignedInArea } from "./navigation";

/**
 * O que o menu pede à página: um evento sem dados e sem resposta, com nome de uma lista fechada.
 * O código é texto fixo, para nada vindo de fora ser executado.
 */
export const COMMAND_SCRIPTS = {
  "new-card": 'window.dispatchEvent(new Event("otto:new-card")); undefined',
  search: 'window.dispatchEvent(new Event("otto:search")); undefined',
  today: 'window.dispatchEvent(new Event("otto:today")); undefined',
  board: 'window.dispatchEvent(new Event("otto:board")); undefined',
  calendar: 'window.dispatchEvent(new Event("otto:calendar")); undefined',
} as const;

export type Command = keyof typeof COMMAND_SCRIPTS;

/**
 * Só envia a uma tela do Otto já carregada e sem diálogo nativo na frente. Se não der, o comando é
 * descartado: guardado, poderia cair na tela seguinte.
 */
export function canSendCommand(
  page: { url: string; loading: boolean; dialogOpen: boolean },
  rules: { appOrigin: string; storageOrigins: string[] },
): boolean {
  return !page.loading && !page.dialogOpen && isSignedInArea(page.url, rules);
}

export interface Commands {
  /** Falso fora da área logada ou sem janela. */
  enabled: boolean;
  send: (command: Command) => void;
}

/** Menus nativos. `reload` é nosso porque, na tela de erro, recarregar volta para o Otto. */
export function menuTemplate(
  t: Strings,
  platform: NodeJS.Platform,
  reload: () => void,
  commands: Commands,
): MenuItemConstructorOptions[] {
  const mac = platform === "darwin";
  const separator: MenuItemConstructorOptions = { type: "separator" };
  const item = (label: string, key: string, command: Command): MenuItemConstructorOptions => ({
    id: command,
    label,
    accelerator: `CmdOrCtrl+${key}`,
    enabled: commands.enabled,
    click: () => commands.send(command),
  });

  const appMenu: MenuItemConstructorOptions = {
    label: "Otto",
    submenu: mac
      ? [
          { role: "about", label: t.about },
          separator,
          { role: "services", label: t.services },
          separator,
          { role: "hide", label: t.hide },
          { role: "hideOthers", label: t.hideOthers },
          { role: "unhide", label: t.showAll },
          separator,
          { role: "quit", label: t.quit },
        ]
      : [{ role: "quit", label: t.quit }],
  };

  return [
    appMenu,
    { label: t.file, submenu: [item(t.newCard, "N", "new-card")] },
    {
      label: t.edit,
      submenu: [
        { role: "undo", label: t.undo },
        { role: "redo", label: t.redo },
        separator,
        { role: "cut", label: t.cut },
        { role: "copy", label: t.copy },
        { role: "paste", label: t.paste },
        { role: "selectAll", label: t.selectAll },
      ],
    },
    {
      label: t.view,
      submenu: [
        item(t.today, "1", "today"),
        item(t.board, "2", "board"),
        item(t.calendar, "3", "calendar"),
        item(t.search, "K", "search"),
        { label: t.reload, accelerator: "CmdOrCtrl+R", click: reload },
        separator,
        { role: "zoomIn", label: t.zoomIn },
        { role: "zoomOut", label: t.zoomOut },
        { role: "resetZoom", label: t.resetZoom },
        separator,
        { role: "togglefullscreen", label: t.fullscreen },
      ],
    },
    {
      label: t.window,
      submenu: [
        { role: "minimize", label: t.minimize },
        ...(mac ? [{ role: "zoom", label: t.zoom } as const] : []),
        { role: "close", label: t.close },
      ],
    },
  ];
}

/** Botão direito: só o que vale para o que foi clicado (campo de texto ou texto selecionado). */
export function contextMenuTemplate(
  t: Strings,
  params: { isEditable: boolean; selectionText: string },
): MenuItemConstructorOptions[] {
  if (params.isEditable) {
    return [
      { role: "cut", label: t.cut },
      { role: "copy", label: t.copy },
      { role: "paste", label: t.paste },
      { type: "separator" },
      { role: "selectAll", label: t.selectAll },
    ];
  }
  return params.selectionText.trim() ? [{ role: "copy", label: t.copy }] : [];
}
