import { createRequire } from "node:module";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { STRINGS, type Locale } from "./i18n";

// Carrega o `main.ts` de verdade com um Electron falso: o que se prova aqui é a ligação dos
// manipuladores, não as funções que eles chamam (essas têm testes próprios).
const fake = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;
  type WindowOpen = (details: { url: string }) => { action: string };
  const appListeners = new Map<string, Listener>();

  function createContents() {
    const listeners = new Map<string, Listener[]>();
    const contents = {
      windowOpen: undefined as WindowOpen | undefined,
      on(name: string, listener: Listener) {
        listeners.set(name, [...(listeners.get(name) ?? []), listener]);
      },
      emit(name: string, ...args: unknown[]) {
        for (const listener of listeners.get(name) ?? []) listener(...args);
      },
      setWindowOpenHandler(handler: WindowOpen) {
        contents.windowOpen = handler;
      },
      loadURL: vi.fn((_url: string) => Promise.resolve()),
      downloadURL: vi.fn(),
      getURL: () => "",
      isDestroyed: () => false,
      isLoadingMainFrame: () => false,
      navigationHistory: { clear: vi.fn() },
    };
    return contents;
  }

  const windows: { webContents: ReturnType<typeof createContents> }[] = [];
  class BrowserWindow {
    webContents = createContents();
    constructor() {
      windows.push(this);
      // Como no Electron, o conteúdo novo é anunciado antes de a janela ser usada.
      appListeners.get("web-contents-created")?.({}, this.webContents);
    }
    on() {}
    once() {}
    show() {}
    focus() {}
    maximize() {}
    restore() {}
    isDestroyed = () => false;
    isVisible = () => true;
    isMinimized = () => false;
  }

  // O que o `main` registrou na sessão, para os testes chamarem como o Electron chamaria.
  type Request = (
    contents: unknown,
    permission: string,
    callback: (granted: boolean) => void,
    details: { requestingUrl: string },
  ) => void;
  const permissions: {
    request?: Request;
    check?: (contents: unknown, permission: string, origin: string) => boolean;
    device?: () => boolean;
  } = {};
  const appUserModelIds: { id: string; windowsBefore: number }[] = [];

  const display = { id: 1, workArea: { x: 0, y: 0, width: 1440, height: 900 } };
  const electron = {
    app: {
      isPackaged: false,
      userAgentFallback: "",
      requestSingleInstanceLock: () => true,
      on: (name: string, listener: Listener) => appListeners.set(name, listener),
      whenReady: () => Promise.resolve(),
      getVersion: () => "0.0.0",
      getLocale: () => "pt-BR",
      getPreferredSystemLanguages: () => ["pt-BR"],
      // Pasta que não existe: nada é lido nem gravado.
      getPath: () => "/nonexistent/otto-test",
      runningUnderARM64Translation: false,
      focus: () => {},
      quit: () => {},
      setAppUserModelId: (id: string) =>
        appUserModelIds.push({ id, windowsBefore: windows.length }),
    },
    BrowserWindow,
    Menu: { setApplicationMenu: () => {}, buildFromTemplate: () => ({ popup: () => {} }) },
    dialog: {
      showMessageBox: vi.fn((..._args: unknown[]) => Promise.resolve({ response: 0 })),
      showMessageBoxSync: vi.fn((..._args: unknown[]) => 0),
    },
    nativeTheme: { shouldUseDarkColors: false, themeSource: "system" },
    screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display] },
    session: {
      defaultSession: {
        fetch: vi.fn(() =>
          Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }),
        ),
        clearStorageData: vi.fn(() => Promise.resolve()),
        clearCache: vi.fn(() => Promise.resolve()),
        cookies: {
          get: vi.fn((_filter: { name: string }): Promise<{ value: string }[]> =>
            Promise.resolve([]),
          ),
          set: () => Promise.resolve(),
        },
        setPermissionRequestHandler: (handler: Request) => (permissions.request = handler),
        setPermissionCheckHandler: (handler: typeof permissions.check) =>
          (permissions.check = handler),
        setDevicePermissionHandler: (handler: () => boolean) => (permissions.device = handler),
      },
    },
    shell: { openExternal: vi.fn((_url: string) => Promise.resolve()) },
  };
  return { electron, windows, permissions, appUserModelIds, appListeners };
});

vi.mock("electron", () => fake.electron);

const ORIGIN = "https://useotto.vercel.app";
const openExternal = fake.electron.shell.openExternal;
type Contents = (typeof fake.windows)[number]["webContents"];
let contents: Contents;

/** Endereços carregados desde o último `beforeEach`, sem as telas próprias (`data:`). */
const loaded = () =>
  contents.loadURL.mock.calls.map(([url]) => url).filter((url) => !url.startsWith("data:"));
const ownScreens = () =>
  contents.loadURL.mock.calls.map(([url]) => url).filter((url) => url.startsWith("data:"));

function navigate(name: "will-navigate" | "will-redirect", url: string, isMainFrame = true) {
  const preventDefault = vi.fn();
  contents.emit(name, { url, isMainFrame, preventDefault });
  return preventDefault;
}

const clickWithCommand = (url: string) => contents.windowOpen!({ url });

function expectSignInStarted() {
  expect(openExternal).toHaveBeenCalledOnce();
  const opened = new URL(openExternal.mock.calls[0]![0]);
  expect(opened.origin + opened.pathname).toBe(`${ORIGIN}/desktop/authorize`);
  expect(ownScreens()).toHaveLength(1);
  expect(loaded()).toEqual([]);
}

beforeAll(async () => {
  vi.useFakeTimers();
  delete process.env.OTTO_APP_URL;
  await import("./main");
  await vi.advanceTimersByTimeAsync(0);
  contents = fake.windows[0]!.webContents;
});

afterAll(() => vi.useRealTimers());

beforeEach(() => {
  contents.loadURL.mockClear();
  openExternal.mockClear();
});

describe("⌘+clique e botão do meio (janela nova)", () => {
  it("em /desktop/login inicia a entrada na mesma janela", () => {
    expect(clickWithCommand(`${ORIGIN}/desktop/login`)).toEqual({ action: "deny" });
    expectSignInStarted();
    expect(fake.windows).toHaveLength(1);
  });

  it("na página de divulgação leva à tela inicial do app", () => {
    expect(clickWithCommand(`${ORIGIN}/`)).toEqual({ action: "deny" });
    expect(loaded()).toEqual([`${ORIGIN}/today`]);
    expect(openExternal).not.toHaveBeenCalled();
  });

  it("em outro link do Otto abre na mesma janela; fora dele, no navegador", () => {
    clickWithCommand(`${ORIGIN}/board`);
    expect(loaded()).toEqual([`${ORIGIN}/board`]);
    expect(openExternal).not.toHaveBeenCalled();

    expect(clickWithCommand("https://example.com/x")).toEqual({ action: "deny" });
    expect(openExternal).toHaveBeenCalledExactlyOnceWith("https://example.com/x");
    expect(loaded()).toEqual([`${ORIGIN}/board`]);
  });
});

describe("botão Baixar do aviso de versão nova (link em janela nova, do site)", () => {
  it("abre no navegador, sem o app baixar nada", () => {
    const url = "https://github.com/ottocreater-hub/otto/releases/latest/download/Otto-mac-x64.dmg";
    expect(clickWithCommand(url)).toEqual({ action: "deny" });
    expect(openExternal).toHaveBeenCalledExactlyOnceWith(url);
    expect(contents.downloadURL).not.toHaveBeenCalled();
    expect(loaded()).toEqual([]);
  });
});

// A ordem é entrada, desvio e só então a regra geral: os dois primeiros são endereços do Otto, que
// a regra geral deixaria passar.
describe("navegação na janela", () => {
  it("/desktop/login é barrado e inicia a entrada", () => {
    expect(navigate("will-navigate", `${ORIGIN}/desktop/login`)).toHaveBeenCalled();
    expectSignInStarted();
  });

  it("cancelar volta para a tela inicial sem abrir o navegador", () => {
    expect(navigate("will-navigate", `${ORIGIN}/desktop/login?cancel=1`)).toHaveBeenCalled();
    expect(loaded()).toEqual([`${ORIGIN}/today`]);
    expect(openExternal).not.toHaveBeenCalled();
  });

  it.each(["will-navigate", "will-redirect"] as const)(
    "%s para a página de divulgação é desviado",
    (name) => {
      expect(navigate(name, `${ORIGIN}/pt`)).toHaveBeenCalled();
      expect(loaded()).toEqual([`${ORIGIN}/today`]);
    },
  );

  it.each(["will-navigate", "will-redirect"] as const)(
    "%s segue a regra geral no resto",
    (name) => {
      expect(navigate(name, `${ORIGIN}/pt/login`)).not.toHaveBeenCalled();
      expect(openExternal).not.toHaveBeenCalled();

      expect(navigate(name, "https://example.com/")).toHaveBeenCalled();
      expect(openExternal).toHaveBeenCalledExactlyOnceWith("https://example.com/");
      expect(loaded()).toEqual([]);
    },
  );

  it("redirecionamento de quadro interno para fora é barrado sem abrir nada", () => {
    expect(navigate("will-redirect", "https://example.com/", false)).toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
    expect(loaded()).toEqual([]);
  });
});

// No `will-prevent-unload` é ao contrário do costume: `preventDefault` deixa sair.
describe("saída com texto não salvo", () => {
  const ask = fake.electron.dialog.showMessageBoxSync;
  const current = fake.electron.session.defaultSession;

  /** O que o Electron faz quando a página segura a saída; devolve se ela foi liberada. */
  function unload() {
    const preventDefault = vi.fn();
    contents.emit("will-prevent-unload", { preventDefault });
    return preventDefault.mock.calls.length > 0;
  }

  beforeEach(() => {
    ask.mockClear();
    // Encerra a troca de tela que um teste anterior tenha deixado liberada.
    contents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false, url: "" });
  });

  it("pergunta presa à janela, com ficar como padrão e no Esc", () => {
    expect(unload()).toBe(false);
    expect(ask).toHaveBeenCalledExactlyOnceWith(fake.windows[0], {
      type: "warning",
      message: "Ainda há mudanças não salvas",
      detail: "Se você sair agora, elas se perdem.",
      buttons: ["Ficar no Otto", "Sair sem salvar"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
  });

  it("deixa sair só quem escolhe sair, e pergunta de novo a cada tentativa", () => {
    ask.mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValueOnce(0);
    expect([unload(), unload(), unload()]).toEqual([false, true, false]);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("não abre uma segunda pergunta por cima da primeira", () => {
    let inner: boolean | undefined;
    ask.mockImplementationOnce(() => {
      inner = unload();
      return 1;
    });
    expect(unload()).toBe(true);
    expect(inner).toBe(false);
    expect(ask).toHaveBeenCalledOnce();
  });

  it("com outro aviso aberto na janela, fica sem abrir o segundo", async () => {
    let close = () => {};
    fake.electron.dialog.showMessageBox.mockImplementationOnce(
      () => new Promise((resolve) => (close = () => resolve({ response: 0 }))),
    );
    // Link de um pedido que esta cópia não fez: abre o aviso e fica esperando o OK.
    const link = `otto://auth/callback?code=${"a".repeat(43)}&state=outra-copia`;
    fake.appListeners.get("open-url")!({ preventDefault: () => {} }, link);
    await vi.advanceTimersByTimeAsync(0);
    expect(unload()).toBe(false);
    expect(ask).not.toHaveBeenCalled();

    close();
    await vi.advanceTimersByTimeAsync(0);
    unload();
    expect(ask).toHaveBeenCalledOnce();
  });

  it("tem os textos nos três idiomas", () => {
    const texts = (locale: Locale) => {
      const t = STRINGS[locale];
      return [t.unsavedTitle, t.unsavedBody, t.stay, t.leave];
    };
    expect(texts("en")).toEqual([
      "You have unsaved changes",
      "If you leave now, they'll be lost.",
      "Stay in Otto",
      "Leave without saving",
    ]);
    expect(texts("es")).toEqual([
      "Todavía hay cambios sin guardar",
      "Si sales ahora, se pierden.",
      "Quedarme en Otto",
      "Salir sin guardar",
    ]);
  });

  // A página pergunta antes de `will-navigate`; o que o app carrega no lugar não repete a pergunta.
  it.each([`${ORIGIN}/desktop/login`, `${ORIGIN}/pt`])(
    "link interceptado (%s) não pergunta duas vezes",
    (url) => {
      navigate("will-navigate", url);
      expect(unload()).toBe(true);
      expect(ask).not.toHaveBeenCalled();
      // Só a troca do app: a saída seguinte pergunta.
      expect(unload()).toBe(false);
      expect(ask).toHaveBeenCalledOnce();
    },
  );

  it("a liberação não sobra para depois de a troca começar", () => {
    navigate("will-navigate", `${ORIGIN}/desktop/login`);
    contents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false, url: "" });
    expect(unload()).toBe(false);
    expect(ask).toHaveBeenCalledOnce();
  });

  describe("na volta do login pelo navegador", () => {
    /** Começa a entrada e volta pelo link, com a página segurando a saída. */
    async function comeBack(response: number) {
      current.fetch.mockClear();
      current.clearStorageData.mockClear();
      navigate("will-navigate", `${ORIGIN}/desktop/login`);
      // A tela de espera começou a carregar: daqui em diante, sair pergunta.
      contents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false, url: "" });
      const state = new URL(openExternal.mock.calls[0]![0]).searchParams.get("state")!;
      contents.loadURL.mockClear();
      // O Electron recusa o carregamento que a pessoa cancelou.
      contents.loadURL.mockImplementationOnce(() => {
        const left = unload();
        return left ? Promise.resolve() : Promise.reject(new Error("ERR_ABORTED"));
      });
      ask.mockReturnValueOnce(response);
      const link = `otto://auth/callback?code=${"a".repeat(43)}&state=${state}`;
      fake.appListeners.get("open-url")!({ preventDefault: () => {} }, link);
      await vi.advanceTimersByTimeAsync(0);
    }

    it("quem fica continua na tela, sem trocar de conta nem apagar nada", async () => {
      await comeBack(0);
      expect(ask).toHaveBeenCalledOnce();
      expect(contents.loadURL).toHaveBeenCalledOnce();
      expect(current.fetch).not.toHaveBeenCalled();
      expect(current.clearStorageData).not.toHaveBeenCalled();
    });

    it("quem sai entra na conta, com uma pergunta só", async () => {
      await comeBack(1);
      expect(ask).toHaveBeenCalledOnce();
      expect(current.fetch).toHaveBeenCalledOnce();
      expect(current.clearStorageData).toHaveBeenCalledOnce();
      expect(loaded()).toEqual([`${ORIGIN}/today`]);
    });
  });
});

describe("permissões", () => {
  const ALLOWED = ["clipboard-sanitized-write", "notifications", "screen-wake-lock"];
  // `media` é o pedido de câmera e microfone.
  const DENIED = [
    "media",
    "geolocation",
    "clipboard-read",
    "display-capture",
    "openExternal",
    "fullscreen",
    "system-wake-lock",
    "unknown",
  ];
  const OUTSIDE = [
    "https://example.com/",
    "http://useotto.vercel.app/",
    "https://useotto.vercel.app.example.com/",
    "https://mrjlgelcwwsdtkzbcohx.supabase.co/",
    `blob:${ORIGIN}/uuid`,
    "data:text/html,x",
    "",
  ];

  /** Os dois pontos: o pedido da página e a consulta do Chromium. */
  function decide(permission: string, url: string) {
    const callback = vi.fn();
    fake.permissions.request!(null, permission, callback, { requestingUrl: url });
    expect(callback).toHaveBeenCalledOnce();
    return [callback.mock.calls[0]![0], fake.permissions.check!(null, permission, url)];
  }

  it.each(ALLOWED)("%s vale para o endereço do Otto", (permission) => {
    expect(decide(permission, `${ORIGIN}/today`)).toEqual([true, true]);
    // A consulta recebe só a origem.
    expect(decide(permission, ORIGIN)).toEqual([true, true]);
  });

  it.each(ALLOWED)("%s é negada fora do endereço do Otto", (permission) => {
    for (const url of OUTSIDE) expect(decide(permission, url), url).toEqual([false, false]);
  });

  it.each(DENIED)("%s é negada até para o Otto", (permission) => {
    expect(decide(permission, `${ORIGIN}/today`)).toEqual([false, false]);
  });

  it("nenhum dispositivo é liberado", () => {
    expect(fake.permissions.device!()).toBe(false);
  });
});

describe("nome do app no Windows", () => {
  const platform = process.platform;
  afterAll(() => Object.defineProperty(process, "platform", { value: platform }));

  async function start(value: NodeJS.Platform) {
    Object.defineProperty(process, "platform", { value });
    fake.appUserModelIds.length = 0;
    fake.windows.length = 0;
    vi.resetModules();
    await import("./main");
    await vi.advanceTimersByTimeAsync(0);
  }

  it("é o mesmo do instalador e vem antes da primeira janela", async () => {
    await start("win32");
    const config = createRequire(import.meta.url)("../electron-builder.config.cjs");
    expect(fake.appUserModelIds).toEqual([{ id: config.appId, windowsBefore: 0 }]);
    expect(fake.windows).toHaveLength(1);
  });

  it("não é chamado no Mac, onde a função não existe", async () => {
    await start("darwin");
    expect(fake.appUserModelIds).toEqual([]);
  });
});

/** Sobe o `main.ts` de novo, do zero, com o Electron falso como o teste o deixou. */
async function restart() {
  fake.windows.length = 0;
  vi.resetModules();
  await import("./main");
  await vi.advanceTimersByTimeAsync(0);
}

describe("o que o app anuncia ao site no user agent", () => {
  const arch = process.arch;
  const { app } = fake.electron;
  afterAll(() => {
    Object.defineProperty(process, "arch", { value: arch });
    app.runningUnderARM64Translation = false;
  });

  it.each([
    ["chip Apple", "arm64", false, "arm64"],
    ["Intel", "x64", false, "x64"],
    ["versão Intel traduzida num chip ARM", "x64", true, "arm64"],
  ])("%s", async (_name, processArch, translated, announced) => {
    Object.defineProperty(process, "arch", { value: processArch });
    app.runningUnderARM64Translation = translated;
    app.userAgentFallback = "Mozilla/5.0";
    await restart();
    expect(app.userAgentFallback).toBe(`Mozilla/5.0 OttoDesktop/0.0.0 OttoArch/${announced}`);
  });
});

describe("idioma escolhido no site", () => {
  const { get } = fake.electron.session.defaultSession.cookies;
  afterAll(() => get.mockImplementation(() => Promise.resolve([])));

  /** O título da pergunta de texto não salvo, na janela que acabou de subir. */
  function dialogLanguage() {
    const ask = fake.electron.dialog.showMessageBoxSync;
    ask.mockClear();
    fake.windows[0]!.webContents.emit("will-prevent-unload", { preventDefault: () => {} });
    return (ask.mock.calls[0]![1] as { message: string }).message;
  }

  it("vem do cookie `otto_locale`, na abertura e a cada página", async () => {
    let chosen = "es";
    // Qualquer outro cookie diz inglês: só o certo pode decidir.
    get.mockImplementation(({ name }) =>
      Promise.resolve([{ value: name === "otto_locale" ? chosen : "en" }]),
    );
    await restart();
    expect(dialogLanguage()).toBe(STRINGS.es.unsavedTitle);

    chosen = "pt-BR";
    fake.windows[0]!.webContents.emit("did-navigate", {}, `${ORIGIN}/today`);
    await vi.advanceTimersByTimeAsync(0);
    expect(dialogLanguage()).toBe(STRINGS["pt-BR"].unsavedTitle);
  });
});
