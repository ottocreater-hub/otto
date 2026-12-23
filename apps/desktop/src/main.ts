import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeTheme,
  net,
  screen,
  session,
  shell,
  type WebContents,
} from "electron";
import mascot from "../assets/offline.png";
import { resolveConfig } from "./config";
import { createCrashLimit } from "./crash-limit";
import { pickLocale, STRINGS, type Locale } from "./i18n";
import { contextMenuTemplate, menuTemplate } from "./menu";
import { canOpenExternally, classifyNavigation, isAppUrl } from "./navigation";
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
import { themeFrom, themeWatchScript } from "./theme";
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
let mainWindow: BrowserWindow | null = null;
const signIn = createSignIn();
let signInExpiry: NodeJS.Timeout | undefined;
const crashes = createCrashLimit();
let crashNoticeOpen = false;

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
  load(contents, statusPage({ kind: "offline", retryUrl }, STRINGS[locale], locale, mascot));
}

const screenUrl = (status: Parameters<typeof statusPage>[0]) =>
  statusPage(status, STRINGS[locale], locale, mascot);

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
  await app.whenReady();
  if (!mainWindow) createWindow();
  const win = mainWindow;
  if (win) {
    if (process.platform === "darwin") app.focus({ steal: true });
    // Aberto pelo próprio link, a janela ainda está escondida: mostra antes do aviso.
    focusWindow();
    const message = STRINGS[locale].foreignSignIn;
    await dialog.showMessageBox(win, { type: "info", message, buttons: ["OK"] });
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
  if (mainWindow) load(mainWindow.webContents, screenUrl({ kind: "loading" }));
  focusWindow();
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
    await dialog.showMessageBox(mainWindow, { type: "info", message, buttons: ["OK"] });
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
  const { response } = await dialog.showMessageBox(mainWindow, {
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
  });

  const contents = win.webContents;
  watchLoading(contents);
  contents.on("dom-ready", () => void followSiteTheme(contents).catch(() => {}));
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

  contents.on("will-navigate", (event) => {
    const action = signInAction(event.url, config.appOrigin);
    if (!action) return guard(event, event.url);
    event.preventDefault();
    if (action === "start") return startSignIn();
    cancelSignIn();
    load(contents, config.startUrl);
  });
  contents.on("will-redirect", (event) => {
    if (event.isMainFrame) guard(event, event.url);
    else if (!isAppUrl(event.url, config)) event.preventDefault();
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
  contents.setWindowOpenHandler(({ url }) => {
    if (canOpenExternally(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
}

/** Tudo negado, menos o Otto copiar texto (botões de copiar código e roteiro). */
function restrictPermissions() {
  const allowed = (permission: string, url: string) =>
    permission === "clipboard-sanitized-write" && isAppUrl(url, config);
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
  const { response } = await dialog.showMessageBox(mainWindow, {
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

  void app.whenReady().then(() => {
    locale = pickLocale(app.getPreferredSystemLanguages()[0] ?? app.getLocale());
    // Só o aplicativo montado, para o modo de desenvolvimento não tomar o `otto://`.
    if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
    nativeTheme.themeSource = readTheme();
    restrictPermissions();
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(menuTemplate(STRINGS[locale], process.platform, reload)),
    );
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
