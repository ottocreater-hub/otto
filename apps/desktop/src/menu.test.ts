import type { MenuItemConstructorOptions } from "electron";
import { describe, expect, it, vi } from "vitest";
import { resolveConfig } from "./config";
import { STRINGS } from "./i18n";
import { canSendCommand, COMMAND_SCRIPTS, menuTemplate, type Command } from "./menu";

const rules = resolveConfig();
const ready = { url: "https://useotto.vercel.app/today", loading: false, dialogOpen: false };

const items = (menu: MenuItemConstructorOptions[]) =>
  menu.flatMap((entry) => (Array.isArray(entry.submenu) ? entry.submenu : []));

describe("comandos do menu", () => {
  it("são só os cinco eventos do contrato, sem dados e sem resposta", () => {
    const names = ["new-card", "search", "today", "board", "calendar"];
    expect(Object.keys(COMMAND_SCRIPTS)).toEqual(names);
    for (const name of names) {
      const events: Event[] = [];
      const window = { dispatchEvent: (event: Event) => events.push(event) };
      const result: unknown = new Function(
        "window",
        `return eval(${JSON.stringify(COMMAND_SCRIPTS[name as Command])})`,
      )(window);
      expect(result).toBeUndefined();
      expect(events.map((event) => event.type)).toEqual([`otto:${name}`]);
      expect(events[0] && "detail" in events[0]).toBe(false);
    }
  });

  it.each(["/today", "/board", "/calendar", "/cards/abc", "/connect", "/series", "/numbers"])(
    "vão para %s",
    (path) => {
      const url = `https://useotto.vercel.app${path}`;
      expect(canSendCommand({ ...ready, url }, rules)).toBe(true);
    },
  );

  it.each([
    ["fora da área logada", { url: "https://useotto.vercel.app/login" }],
    ["em caminho só parecido", { url: "https://useotto.vercel.app/todayx" }],
    ["em outro endereço", { url: "https://evil.example/today" }],
    ["em tela do próprio app", { url: "data:text/html,/today" }],
    ["com a página carregando", { loading: true }],
    ["com diálogo nativo aberto", { dialogOpen: true }],
  ])("são descartados %s", (_name, change) => {
    expect(canSendCommand({ ...ready, ...change }, rules)).toBe(false);
  });

  it("aparecem no menu com os atalhos, desativados fora da área logada", () => {
    const send = vi.fn();
    for (const platform of ["darwin", "win32"] as const) {
      for (const enabled of [true, false]) {
        const menu = menuTemplate(STRINGS["pt-BR"], platform, () => {}, { enabled, send });
        const commands = items(menu).filter((item) => item.id);
        expect(commands.map((item) => [item.label, item.accelerator, item.enabled])).toEqual([
          ["Novo cartão", "CmdOrCtrl+N", enabled],
          ["Hoje", "CmdOrCtrl+1", enabled],
          ["Quadro", "CmdOrCtrl+2", enabled],
          ["Calendário", "CmdOrCtrl+3", enabled],
          ["Buscar", "CmdOrCtrl+K", enabled],
        ]);
      }
    }
  });
});
