import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
      emit(name: string, event: unknown) {
        for (const listener of listeners.get(name) ?? []) listener(event);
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
      focus: () => {},
      quit: () => {},
    },
    BrowserWindow,
    Menu: { setApplicationMenu: () => {}, buildFromTemplate: () => ({ popup: () => {} }) },
    dialog: { showMessageBox: vi.fn(() => Promise.resolve({ response: 0 })) },
    nativeTheme: { shouldUseDarkColors: false, themeSource: "system" },
    net: { fetch: vi.fn() },
    screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display] },
    session: {
      defaultSession: {
        cookies: { get: () => Promise.resolve([]), set: () => Promise.resolve() },
        setPermissionRequestHandler: () => {},
        setPermissionCheckHandler: () => {},
        setDevicePermissionHandler: () => {},
      },
    },
    shell: { openExternal: vi.fn((_url: string) => Promise.resolve()) },
  };
  return { electron, windows };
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
