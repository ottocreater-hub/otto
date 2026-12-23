import type { MenuItemConstructorOptions } from "electron";
import type { Strings } from "./i18n";

/** Menus nativos. `reload` é nosso porque, na tela de erro, recarregar volta para o Otto. */
export function menuTemplate(
  t: Strings,
  platform: NodeJS.Platform,
  reload: () => void,
): MenuItemConstructorOptions[] {
  const mac = platform === "darwin";
  const separator: MenuItemConstructorOptions = { type: "separator" };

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
