import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  type MessageBoxOptions,
  nativeTheme,
  net,
  screen,
  session,
  shell,
  type WebContents,
} from "electron";
import mascot from "../assets/offline.png";
import { APP_ID, resolveConfig } from "./config";
import { createCrashLimit } from "./crash-limit";
import { pickLocale, STRINGS, type Locale } from "./i18n";
import { savedLocale, startLocale } from "./language";
import {
  canSendCommand,
  COMMAND_SCRIPTS,
  contextMenuTemplate,
  menuTemplate,
  type Command,
} from "./menu";
import {
  canOpenExternally,
  classifyNavigation,
  isAppUrl,
  isLandingUrl,
  isSignedInArea,
  isStaleHistory,
  signedInHint,
} from "./navigation";
import {
  browserSignInUrl,
  cancelLink,
  createSignIn,
  exchangeCode,
  findDeepLink,
  PROTOCOL,
  signInAction,
  startLink,
} from "./sign-in";
import { COLORS, statusPage } from "./status-page";
import { frameOptions, themeFrom, themeWatchScript } from "./theme";
import { assetName, downloadUrl, findNewerVersion } from "./update";
import { MIN_SIZE, restoreWindowState } from "./window-state";

/** Quanto esperar o site responder antes de mostrar a tela de sem internet. */
const LOAD_TIMEOUT_MS = 30_000;
/** Código do Chromium para navegação cancelada: não é falha. */
const ERR_ABORTED = -3;
/** Mundo isolado do aplicativo nas páginas; o 0 é o da própria página. */
const APP_WORLD = 1000;

// Só no app montado. A porta de depuração do Chromium não tem senha e entrega até o cookie da sessão
// a quem iniciar o Otto com ela. Tirar a opção é reforço, não barreira: quem já inicia programas na
// conta da pessoa tem outros caminhos.
if (app.isPackaged) {
  app.commandLine.removeSwitch("remote-debugging-port");
  app.commandLine.removeSwitch("remote-debugging-pipe");
}

const config = resolveConfig(process.env.OTTO_APP_URL);
let locale: Locale = "en";
let systemLocale: Locale = "en";
/** Resolve quando o idioma, o menu e a primeira janela estão prontos. */
let started: Promise<void>;
let mainWindow: BrowserWindow | null = null;
const signIn = createSignIn();
let signInExpiry: NodeJS.Timeout | undefined;
const crashes = createCrashLimit();
let crashNoticeOpen = false;
let nativeDialogs = 0;
let menuKey = "";

/** Diálogo nativo na janela: enquanto aberto, os comandos do menu são ignorados. */
async function showBox(win: BrowserWindow, options: MessageBoxOptions) {
  nativeDialogs++;
  try {
    return await dialog.showMessageBox(win, options);
  } finally {
    nativeDialogs--;
  }
}

function sendCommand(command: Command) {
  const contents = mainWindow?.webContents;
  if (!contents) return;
  const page = {
    url: contents.getURL(),
    loading: contents.isLoadingMainFrame(),
    dialogOpen: nativeDialogs > 0,
  };
  if (!canSendCommand(page, config)) return;
  const code = COMMAND_SCRIPTS[command];
  void contents.executeJavaScriptInIsolatedWorld(APP_WORLD, [{ code }]).catch(() => {});
}

/** Refaz o menu quando muda o idioma ou se os comandos valem na tela atual. */
function refreshMenu() {
  const enabled = !!mainWindow && isSignedInArea(mainWindow.webContents.getURL(), config);
  const key = `${locale} ${enabled}`;
  if (key === menuKey) return;
  menuKey = key;
  const commands = { enabled, send: sendCommand };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(menuTemplate(STRINGS[locale], process.platform, reload, commands)),
  );
}

const stateFile = () => join(app.getPath("userData"), "window-state.json");

function readWindowState() {
  let saved: unknown;
  try {
    saved = JSON.parse(readFileSync(stateFile(), "utf8"));
  } catch {
    saved = undefined;
  }
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter((display) => display.id !== primary.id);
  return restoreWindowState(
    saved,
    [primary, ...others].map((display) => display.workArea),
  );
}

function saveWindowState(win: BrowserWindow) {
  try {
    const state = { ...win.getNormalBounds(), maximized: win.isMaximized() };
    writeFileSync(stateFile(), JSON.stringify(state));
  } catch {
    // Perder o tamanho da janela não impede o uso.
  }
}

const themeFile = () => join(app.getPath("userData"), "theme.json");

/** Último tema visto, para a janela e as telas sem internet. */
function readTheme() {
  try {
    return themeFrom(JSON.parse(readFileSync(themeFile(), "utf8")));
  } catch {
    return themeFrom(undefined);
  }
}

function applyTheme(stored: string) {
  const theme = themeFrom(stored);
  if (nativeTheme.themeSource === theme) return;
  nativeTheme.themeSource = theme;
  try {
    writeFileSync(themeFile(), JSON.stringify(theme));
  } catch {
    // Sem gravar, a próxima abertura começa no tema padrão até o site carregar.
  }
}

const signedInFile = () => join(app.getPath("userData"), "signed-in.json");

/** Havia conta aberta na última tela vista? Um sim ou não, sem nada sobre a conta. */
function readSignedIn(): boolean {
  try {
    return JSON.parse(readFileSync(signedInFile(), "utf8")) === true;
  } catch {
    return false;
  }
}

function rememberSignedIn(url: string) {
  const hint = signedInHint(url, config);
  if (hint === null || hint === readSignedIn()) return;
  try {
    writeFileSync(signedInFile(), JSON.stringify(hint));
  } catch {
    // Só muda o desenho das telas do app.
  }
}

/** O seletor de idioma do site recarrega a página: basta reler o cookie a cada uma. */
async function followLocale() {
  const next =
    (await savedLocale(session.defaultSession.cookies, config.appOrigin)) ?? systemLocale;
  if (next === locale) return;
  locale = next;
  refreshMenu();
}

/** Acompanha a escolha de tema da página aberta, até ela sair. */
async function followSiteTheme(contents: WebContents) {
  let known: string | null = null;
  while (!contents.isDestroyed() && isAppUrl(contents.getURL(), config)) {
    const code = themeWatchScript(known);
    const stored: unknown = await contents.executeJavaScriptInIsolatedWorld(APP_WORLD, [{ code }]);
    if (typeof stored !== "string") return;
    known = stored;
    applyTheme(stored);
  }
}

/** Trocar de página enquanto outra carrega rejeita a primeira; as falhas chegam por evento. */
const load = (contents: WebContents, url: string) => void contents.loadURL(url).catch(() => {});

function showOffline(contents: WebContents, failedUrl: string) {
  const retryUrl = isAppUrl(failedUrl, config) ? failedUrl : config.startUrl;
  load(contents, screenUrl({ kind: "offline", retryUrl }));
}

/** Abrindo e sem internet seguem a forma da tela que vem depois; a entrada é sempre uma coluna. */
function screenUrl(status: Parameters<typeof statusPage>[0]) {
  const appScreen = status.kind === "loading" || status.kind === "offline";
  const frame = appScreen && readSignedIn() ? "sidebar" : "column";
  return statusPage(status, STRINGS[locale], locale, mascot, frame);
}

const waitingScreen = () =>
  screenUrl({
    kind: "sign-in",
    openUrl: startLink(config.appOrigin),
    cancelUrl: cancelLink(config.appOrigin),
  });

/** Mostra a página na janela; se ela foi fechada (no Mac), abre outra já nessa página. */
function showPage(url: string) {
  if (mainWindow) load(mainWindow.webContents, url);
  else createWindow(url);
}

function focusWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** Vezes em que a pessoa escolheu ficar: quem pediu a troca de tela confere se ela aconteceu. */
let stays = 0;

/** A página já respondeu à saída e o app vai pôr outra coisa no lugar: essa troca não pergunta. */
const answered = new WeakSet<WebContents>();

/**
 * O site segura a saída quando há texto não salvo, e sem esta pergunta o Electron só não fecha, sem
 * dizer nada. É síncrona porque a resposta só vale dentro do próprio evento.
 */
function askToLeave(win: BrowserWindow): boolean {
  // Saindo pelo Dock, ao desligar o Mac ou minimizada, a pergunta ficaria escondida.
  if (process.platform === "darwin") app.focus({ steal: true });
  focusWindow();
  // Já há um aviso preso à janela: um segundo ficaria na fila, sem aparecer, e travaria o app.
  if (nativeDialogs > 0) return false;
  const t = STRINGS[locale];
  nativeDialogs += 1;
  // No Mac o Electron dá a um botão o Enter ou o Esc, nunca os dois: com os dois ids em "ficar",
  // vale o Esc e o Enter não faz nada. Nenhuma tecla faz sair sem querer.
  const response = dialog.showMessageBoxSync(win, {
    type: "warning",
    message: t.unsavedTitle,
    detail: t.unsavedBody,
    buttons: [t.stay, t.leave],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  nativeDialogs -= 1;
  return response === 1;
}

function cancelSignIn() {
  clearTimeout(signInExpiry);
  signIn.cancel();
}

function startSignIn() {
  const attempt = signIn.begin();
  clearTimeout(signInExpiry);
  signInExpiry = setTimeout(() => {
    cancelSignIn();
    if (mainWindow) load(mainWindow.webContents, config.startUrl);
  }, attempt.expiresAt - Date.now());
  showPage(waitingScreen());
  void shell.openExternal(browserSignInUrl(config.appOrigin, attempt));
}

let foreignNoticeOpen = false;

/** O link não é de um pedido desta cópia: avisa, sem usar o código. Um aviso por vez. */
async function explainForeignLink() {
  if (foreignNoticeOpen) return;
  foreignNoticeOpen = true;
  await started;
  if (!mainWindow) createWindow();
  const win = mainWindow;
  if (win) {
    if (process.platform === "darwin") app.focus({ steal: true });
    // Aberto pelo próprio link, a janela ainda está escondida: mostra antes do aviso.
    focusWindow();
    const message = STRINGS[locale].foreignSignIn;
    await showBox(win, { type: "info", message, buttons: ["OK"] });
  }
  foreignNoticeOpen = false;
}

/**
 * Link `otto://`: só o do pedido em andamento entra. O de um pedido que esta cópia não fez ganha um
 * aviso; o repetido, cancelado ou vencido é ignorado.
 */
async function openDeepLink(link: string) {
  const grant = signIn.accept(link);
  if (!grant) {
    if (signIn.isForeign(link)) await explainForeignLink();
    return;
  }
  clearTimeout(signInExpiry);
  if (process.platform === "darwin") app.focus({ steal: true });
  focusWindow();
  if (mainWindow) {
    // Com texto não salvo, esta troca de tela pergunta; quem escolhe ficar desiste desta entrada,
    // antes de qualquer coisa da conta anterior ser apagada.
    const before = stays;
    await mainWindow.webContents.loadURL(screenUrl({ kind: "loading" })).catch(() => {});
    if (stays !== before) return;
  }
  const result = await exchangeCode(
    (url, init) => session.defaultSession.fetch(url, init),
    config.appOrigin,
    grant,
  );
  if (!result.ok) {
    showPage(
      screenUrl({
        kind: "sign-in-failed",
        retryUrl: startLink(config.appOrigin),
        backUrl: config.startUrl,
        busy: result.busy,
      }),
    );
    return focusWindow();
  }
  await forgetPreviousAccount();
  showPage(config.startUrl);
  focusWindow();
  if (result.email && mainWindow) {
    const message = STRINGS[locale].signedInAs.replace("{email}", () => result.email ?? "");
    await showBox(mainWindow, { type: "info", message, buttons: ["OK"] });
  }
}

/** Apaga o que a conta anterior deixou. Os cookies ficam: são a sessão que acabou de entrar. */
async function forgetPreviousAccount() {
  const current = session.defaultSession;
  await current.clearStorageData({
    storages: ["localstorage", "indexdb", "cachestorage", "serviceworkers", "filesystem"],
  });
  await current.clearCache();
  mainWindow?.webContents.navigationHistory.clear();
}

function reload() {
  const contents = mainWindow?.webContents;
  if (!contents) return;
  if (isAppUrl(contents.getURL(), config)) contents.reload();
  else load(contents, config.startUrl);
}

/** A tela travou vezes demais: para de recarregar e deixa a pessoa decidir. */
async function askAfterCrashes() {
  if (crashNoticeOpen || !mainWindow) return;
  crashNoticeOpen = true;
  const t = STRINGS[locale];
  focusWindow();
  const { response } = await showBox(mainWindow, {
    type: "error",
    message: t.crashTitle,
    detail: t.crashBody,
    buttons: [t.retry, t.closeApp],
    defaultId: 0,
    cancelId: 1,
  });
  crashNoticeOpen = false;
  if (response !== 0) return app.quit();
  crashes.reset();
  showPage(config.startUrl);
}

/** Tela de erro para falha de rede, demora demais ou página que travou. */
function watchLoading(contents: WebContents) {
  let timer: NodeJS.Timeout | undefined;
  const stop = () => clearTimeout(timer);

  contents.on("did-start-navigation", (details) => {
    if (!details.isMainFrame || details.isSameDocument) return;
    stop();
    if (!isAppUrl(details.url, config)) return;
    timer = setTimeout(() => {
      contents.stop();
      showOffline(contents, details.url);
    }, LOAD_TIMEOUT_MS);
  });
  contents.on("did-navigate", stop);
  contents.on("did-stop-loading", stop);
  contents.on("destroyed", stop);

  contents.on("did-fail-load", (_event, errorCode, _description, url, isMainFrame) => {
    if (!isMainFrame || errorCode === ERR_ABORTED || url.startsWith("data:")) return;
    stop();
    // Fora do evento, para a página de erro do Chromium não passar na frente da nossa.
    setImmediate(() => !contents.isDestroyed() && showOffline(contents, url));
  });
  contents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit") return;
    if (!crashes.allow()) return void askAfterCrashes();
    setImmediate(() => !contents.isDestroyed() && showOffline(contents, config.startUrl));
  });
}

function createWindow(firstUrl = signIn.isPending() ? waitingScreen() : config.startUrl) {
  const state = readWindowState();
  const theme = nativeTheme.shouldUseDarkColors ? COLORS.dark : COLORS.light;
  const win = new BrowserWindow({
    ...state,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    title: "Otto",
    backgroundColor: theme.background,
    ...frameOptions(process.platform),
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      devTools: !app.isPackaged,
    },
  });
  mainWindow = win;
  if (state.maximized) win.maximize();

  const show = () => !win.isDestroyed() && !win.isVisible() && win.show();
  win.once("ready-to-show", show);
  setTimeout(show, 3000);
  win.on("close", () => saveWindowState(win));
  win.on("closed", () => {
    mainWindow = null;
    refreshMenu();
  });

  const contents = win.webContents;
  watchLoading(contents);
  // Fechar, sair, recarregar ou trocar de tela. Aqui `preventDefault` é o que deixa sair.
  contents.on("will-prevent-unload", (event) => {
    if (answered.delete(contents) || askToLeave(win)) event.preventDefault();
    else stays += 1;
  });
  // "Voltar" não pode levar de volta a "Abrindo o Otto…" nem à espera do navegador.
  let previousUrl = "";
  contents.on("did-navigate", (_event, url) => {
    if (isStaleHistory(previousUrl, url, config)) contents.navigationHistory.clear();
    previousUrl = url;
  });
  contents.on("dom-ready", () => void followSiteTheme(contents).catch(() => {}));
  // Carregamento de página e troca de tela sem recarregar (entrar por e-mail, por exemplo).
  const onScreen = (url: string) => {
    rememberSignedIn(url);
    refreshMenu();
  };
  contents.on("did-navigate", (_event, url) => {
    onScreen(url);
    if (isAppUrl(url, config)) void followLocale();
  });
  contents.on("did-navigate-in-page", (_event, url, isMainFrame) => {
    if (isMainFrame) onScreen(url);
  });
  // Voltar ao site (menu "Recarregar", por exemplo) é desistir de entrar pelo navegador.
  contents.on("did-navigate", (_event, url) => {
    if (isAppUrl(url, config)) cancelSignIn();
  });
  void contents
    .loadURL(screenUrl({ kind: "loading" }))
    .then(() => load(contents, firstUrl))
    .catch(() => {});
}

/** Regras que valem para qualquer conteúdo web que venha a existir. */
function hardenContents(contents: WebContents) {
  const guard = (event: { preventDefault: () => void }, url: string) => {
    const destination = classifyNavigation(url, config);
    if (destination === "internal") return;
    event.preventDefault();
    if (destination === "download") contents.downloadURL(url);
    else if (destination === "external") void shell.openExternal(url);
  };

  /** Trata o que não é uma navegação comum dentro do Otto; devolve se já tratou. */
  const intercept = (url: string): boolean => {
    const action = signInAction(url, config.appOrigin);
    if (action === "start") startSignIn();
    else if (action === "cancel") {
      cancelSignIn();
      load(contents, config.startUrl);
    } else if (isLandingUrl(url, config)) load(contents, config.startUrl);
    else return false;
    return true;
  };

  /**
   * Barra a navegação da página e deixa o app carregar outra coisa. A pergunta de texto não salvo
   * vem antes destes eventos, então o carregamento do app não pode repeti-la.
   */
  const replace = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    answered.add(contents);
  };
  // O começo da troca vem depois da pergunta dela: daí em diante a resposta não vale mais.
  contents.on("did-start-navigation", () => void answered.delete(contents));

  contents.on("will-navigate", (event) => {
    if (intercept(event.url)) replace(event);
    else guard(event, event.url);
  });
  contents.on("will-redirect", (event) => {
    if (!event.isMainFrame) {
      if (!isAppUrl(event.url, config)) event.preventDefault();
    } else if (isLandingUrl(event.url, config)) {
      replace(event);
      load(contents, config.startUrl);
    } else guard(event, event.url);
  });
  contents.on("will-frame-navigate", (event) => {
    if (!event.isMainFrame && !isAppUrl(event.url, config)) event.preventDefault();
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.on("context-menu", (_event, params) => {
    const template = contextMenuTemplate(STRINGS[locale], params);
    if (template.length > 0) Menu.buildFromTemplate(template).popup();
  });
  contents.on("select-bluetooth-device", (event, _devices, callback) => {
    event.preventDefault();
    callback("");
  });
  // ⌘+clique e botão do meio: link do Otto abre na mesma janela, com as mesmas regras. `loadURL` não
  // dispara `will-navigate`, por isso passa por `intercept` aqui.
  contents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url, config)) {
      if (!intercept(url)) load(contents, url);
    } else if (canOpenExternally(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
}

/**
 * O que o próprio Otto pode usar: copiar texto (código e roteiro), mostrar o aviso do sistema
 * (lembrete) e manter a tela ligada (modo gravação).
 */
const OTTO_PERMISSIONS = new Set([
  "clipboard-sanitized-write",
  "notifications",
  "screen-wake-lock",
]);

/** Tudo o mais é negado, e de outra origem também estas três. */
function restrictPermissions() {
  const allowed = (permission: string, url: string) =>
    OTTO_PERMISSIONS.has(permission) && isAppUrl(url, config);
  const current = session.defaultSession;
  current.setPermissionRequestHandler((_contents, permission, callback, details) =>
    callback(allowed(permission, details.requestingUrl)),
  );
  current.setPermissionCheckHandler((_contents, permission, origin) => allowed(permission, origin));
  current.setDevicePermissionHandler(() => false);
}

async function checkForUpdate() {
  const arch = app.runningUnderARM64Translation ? "arm64" : process.arch;
  const asset = assetName(process.platform, arch);
  if (!asset) return;
  const version = await findNewerVersion(app.getVersion(), (url, init) => net.fetch(url, init));
  if (!version || !mainWindow) return;
  const t = STRINGS[locale];
  const { response } = await showBox(mainWindow, {
    type: "info",
    message: t.updateTitle,
    detail: t.updateBody.replace("{version}", version).replace("{current}", app.getVersion()),
    buttons: [t.download, t.later],
    defaultId: 0,
    cancelId: 1,
  });
  if (response === 0) void shell.openExternal(downloadUrl(asset));
}

function start() {
  if (process.platform === "win32") app.setAppUserModelId(APP_ID);
  app.on("web-contents-created", (_event, contents) => hardenContents(contents));
  // O site usa isto só para mostrar "Entrar pelo navegador"; não é prova de segurança.
  app.userAgentFallback = `${app.userAgentFallback} OttoDesktop/${app.getVersion()}`;
  // Antes do `ready`, senão o Mac perde o link que abriu o aplicativo. Fechado, ele não tem pedido
  // em andamento: o código não é usado, e o Otto abre e avisa.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    void openDeepLink(url);
  });
  // Windows: o link chega como argumento de uma segunda cópia, que se encerra.
  app.on("second-instance", (_event, argv) => {
    focusWindow();
    const link = findDeepLink(argv);
    if (link) void openDeepLink(link);
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  started = app.whenReady().then(async () => {
    systemLocale = pickLocale(app.getPreferredSystemLanguages()[0] ?? app.getLocale());
    locale = await startLocale(session.defaultSession.cookies, config.appOrigin, systemLocale);
    // Só o aplicativo montado, para o modo de desenvolvimento não tomar o `otto://`.
    if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
    nativeTheme.themeSource = readTheme();
    restrictPermissions();
    refreshMenu();
    createWindow();
    // Windows fechado: o link que abriu o aplicativo vem nos argumentos.
    const link = process.platform === "win32" ? findDeepLink(process.argv) : null;
    if (link) void openDeepLink(link);
    app.on("activate", () => {
      if (!mainWindow) createWindow();
    });
    if (app.isPackaged) setTimeout(() => void checkForUpdate(), 5000);
  });
}

if (app.requestSingleInstanceLock()) start();
else app.quit();
