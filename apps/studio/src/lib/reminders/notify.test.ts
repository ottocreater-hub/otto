import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canNotify,
  deviceOf,
  holdTitle,
  reminderState,
  sendTestNotification,
  shouldAsk,
  showSystemNotification,
} from "./notify";

const app = (os: string, version: string) =>
  `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 OttoDesktop/${version}`;
const MAC = "Macintosh; Intel Mac OS X 10_15_7";
const WIN = "Windows NT 10.0; Win64; x64";
const chrome = deviceOf(`Mozilla/5.0 (${MAC}) Chrome/140.0 Safari/537.36`, 0);
const phone = deviceOf("Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36", 5);
const ipad = deviceOf(`Mozilla/5.0 (${MAC}) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15`, 5);
const mac = deviceOf(app(MAC, "0.3.0"), 0);
const win = deviceOf(app(WIN, "0.3.0"), 0);
const old = deviceOf(app(WIN, "0.2.0"), 0);

const state = (
  device: typeof chrome,
  permission: NotificationPermission | null,
  { on = true, asking = false } = {},
) => reminderState(device, { on, asking, permission });

describe("estado de cada aparelho", () => {
  it("separa navegador, apps, celular e desligado", () => {
    expect(state(chrome, "granted", { on: false })).toBe("off");
    expect(state(chrome, "default", { asking: true })).toBe("asking");
    expect(state(chrome, "granted")).toBe("system");
    expect(state(chrome, "denied")).toBe("blocked");
    expect(state(chrome, "default")).toBe("insideOnly");
    expect(state(chrome, null)).toBe("insideOnly");
    expect(state(win, "granted")).toBe("desktopWin");
    expect(state(old, "granted")).toBe("oldApp");
    expect(state(deviceOf(app(MAC, "0.1.0"), 0), "granted")).toBe("oldApp");
    expect(state(phone, "granted")).toBe("mobile");
    expect(state(ipad, null, { on: false })).toBe("mobile");
  });

  it("no app do Mac nunca diz esperando nem bloqueado", () => {
    for (const permission of ["default", "granted", "denied", null] as const) {
      expect(state(mac, permission, { asking: true })).toBe("desktopMac");
    }
  });

  it("só pede permissão onde o aviso do computador existe", () => {
    expect(shouldAsk(chrome, "default")).toBe(true);
    for (const [device, permission] of [
      [chrome, "granted"],
      [chrome, "denied"],
      [chrome, null],
      [phone, "default"],
      [ipad, "default"],
      [old, "default"],
    ] as const) {
      expect(shouldAsk(device, permission)).toBe(false);
    }
    expect(canNotify(win, "granted")).toBe(true);
    expect(canNotify(old, "granted")).toBe(false);
    expect(canNotify(phone, "granted")).toBe(false);
  });
});

describe("aviso do computador", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  class Notice {
    static last: Notice;
    onclick: (() => void) | null = null;
    onerror: (() => void) | null = null;
    close = vi.fn();
    constructor(
      readonly title: string,
      readonly options: NotificationOptions,
    ) {
      Notice.last = this;
    }
  }
  const api = Notice as unknown as typeof Notification;
  const refuses = function () {
    throw new TypeError("Illegal constructor");
  } as unknown as typeof Notification;

  it("leva só título e texto, e o clique traz a janela", () => {
    const focus = vi.fn();
    vi.stubGlobal("window", { focus });
    const onClick = vi.fn();
    showSystemNotification(api, { title: "Publicar às 18:00", body: "Vídeo", tag: "k", onClick });
    expect(Notice.last.options).toEqual({ body: "Vídeo", tag: "k" });
    Notice.last.onclick?.();
    expect(focus).toHaveBeenCalled();
    expect(onClick).toHaveBeenCalled();
    expect(
      showSystemNotification(refuses, { title: "t", body: "b", tag: "k", onClick }),
    ).toBeNull();
  });

  it("o teste diz se enviou ou falhou, e o clique nele não abre nada", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { focus: vi.fn() });
    const sent = sendTestNotification(api, { title: "Teste", body: "Assim." });
    Notice.last.onclick?.();
    await vi.runAllTimersAsync();
    await expect(sent).resolves.toBe("sent");

    const failed = sendTestNotification(api, { title: "Teste", body: "Assim." });
    Notice.last.onerror?.();
    await expect(failed).resolves.toBe("failed");
    await expect(sendTestNotification(refuses, { title: "t", body: "b" })).resolves.toBe("failed");
  });
});

describe("título da janela", () => {
  it("fica com o lembrete mesmo quando a tela muda, e depois volta o título atual", () => {
    const doc = { title: "Hoje" };
    let changed = () => {};
    const stop = vi.fn();
    const release = holdTitle(doc, "Publicar às 18:00", (listener) => {
      changed = listener;
      return stop;
    });
    expect(doc.title).toBe("Publicar às 18:00 · Otto");
    doc.title = "Calendário";
    changed();
    expect(doc.title).toBe("Publicar às 18:00 · Otto");
    release();
    expect(stop).toHaveBeenCalled();
    expect(doc.title).toBe("Calendário");
  });
});
