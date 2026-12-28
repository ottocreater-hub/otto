/**
 * Prova a saída com texto não salvo no Electron de verdade, com o `dist/main.js` montado e uma página
 * local que segura a saída. Só a resposta da pergunta é simulada. Precisa de tela, por isso fica fora
 * do CI: `pnpm check:unload`. Cada caso roda num processo próprio, com perfil descartável.
 */
const { spawnSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const http = require("node:http");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const ACTIONS = [
  "recarregar",
  "trocar de página",
  "fechar a janela",
  "sair do app",
  "botão de entrar",
  "volta do login",
];
const CHOICES = ["ficar", "sair"];

if (!process.versions.electron) runAll();
else void runCase(process.env.CASE_ACTION, process.env.CASE_CHOICE);

function runAll() {
  let failed = 0;
  for (const action of ACTIONS) {
    for (const choice of CHOICES) {
      const profile = mkdtempSync(join(tmpdir(), "otto-unload-"));
      const run = spawnSync(require("electron"), [__filename], {
        env: { ...process.env, CASE_ACTION: action, CASE_CHOICE: choice, CASE_PROFILE: profile },
        encoding: "utf8",
        timeout: 30_000,
      });
      rmSync(profile, { recursive: true, force: true });
      // Só vale com o processo encerrado sozinho e a confirmação impressa.
      const ok = run.status === 0 && run.stdout.includes("CASO OK");
      if (!ok) failed += 1;
      const why = ok ? "" : ` (${run.stdout.match(/FALHOU.*/)?.[0] ?? `status ${run.status}`})`;
      console.log(`${ok ? "ok  " : "ERRO"} ${action}: ${choice}${why}`);
    }
  }
  process.exit(failed ? 1 : 0);
}

async function runCase(action, choice) {
  const { app, BrowserWindow, dialog, Menu, shell } = require("electron");
  app.setPath("userData", process.env.CASE_PROFILE);

  const hits = [];
  const server = http.createServer((request, response) => {
    const path = request.url.split("?")[0];
    hits.push(path);
    if (path === "/desktop/exchange") {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end("{}");
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<textarea></textarea><script>
      addEventListener("beforeunload", (e) => document.querySelector("textarea").value && e.preventDefault());
    </script>`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  process.env.OTTO_APP_URL = origin;

  let asked = 0;
  dialog.showMessageBoxSync = () => {
    asked += 1;
    return choice === "sair" ? 1 : 0;
  };
  let state = "";
  shell.openExternal = async (url) => void (state = new URL(url).searchParams.get("state"));

  const fail = (what) => {
    console.log(`FALHOU: ${what}`);
    app.exit(1);
  };
  const expect = (value, what) => value || fail(what);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (test, what) => {
    for (let i = 0; i < 100; i += 1) {
      if (await test()) return;
      await sleep(50);
    }
    fail(what);
  };
  // Encerrar de verdade é o app chegar ao `will-quit` e o processo terminar com 0.
  app.on("will-quit", () => {
    const expected = action === "sair do app" && choice === "sair" && asked === 1;
    console.log(expected ? "CASO OK" : "FALHOU: o app encerrou fora de hora");
    if (!expected) process.exitCode = 1;
  });

  require("../dist/main.js");
  await until(() => BrowserWindow.getAllWindows()[0], "janela não abriu");
  const win = BrowserWindow.getAllWindows()[0];
  const contents = win.webContents;
  const onPage = () => contents.getURL() === `${origin}/today` && !contents.isLoading();
  await until(onPage, "a página não carregou");
  // Com `userGesture`, como quem digitou: sem isso o Chromium ignora o `beforeunload`.
  const run = (code) => contents.executeJavaScript(code, true);
  await run(`document.querySelector("textarea").value = "rascunho"`);
  const text = () => run(`document.querySelector("textarea").value`);
  const pageLoads = () => hits.filter((path) => path === "/today").length;

  const reloadItem = () =>
    Menu.getApplicationMenu()
      .items.flatMap((item) => item.submenu?.items ?? [])
      .find((item) => item.accelerator === "CmdOrCtrl+R");
  const attempt = {
    recarregar: () => reloadItem().click(),
    "trocar de página": () => void run(`location.href = "/board"`),
    "fechar a janela": () => win.close(),
    "sair do app": () => app.quit(),
    // Link que o app intercepta: a página pergunta, e a tela de espera não pode perguntar de novo.
    "botão de entrar": () => void run(`location.href = "/desktop/login"`),
    "volta do login": () => {
      const link = `otto://auth/callback?code=${"a".repeat(43)}&state=${state}`;
      app.emit("open-url", { preventDefault() {} }, link);
    },
  }[action];

  if (action === "volta do login") {
    // Só há texto na tela na volta se a pessoa começou a entrar com ⌘+clique e ficou nela.
    const wanted = choice;
    choice = "ficar";
    await run(`window.open("/desktop/login")`);
    await until(() => asked === 1 && state, "a entrada não começou");
    await sleep(300);
    choice = wanted;
    asked = 0;
  }

  attempt();
  await until(() => asked === 1, "não perguntou");

  if (choice === "ficar") {
    await sleep(700);
    expect(!win.isDestroyed() && onPage(), "saiu da tela");
    expect((await text()) === "rascunho", "perdeu o texto");
    expect(pageLoads() === 1 && !hits.includes("/board"), "carregou outra página");
    expect(!hits.includes("/desktop/exchange"), "trocou de conta");
    expect(asked === 1, "perguntou duas vezes");
    // A próxima tentativa pergunta de novo. A volta do login vale uma vez só: tenta recarregar.
    if (action === "volta do login") reloadItem().click();
    else attempt();
    await until(() => asked === 2, "não perguntou de novo");
    await sleep(300);
    console.log("CASO OK");
    return app.exit(0);
  }

  if (action === "sair do app") return; // o `will-quit` confirma
  if (action === "recarregar") await until(() => pageLoads() === 2 && onPage(), "não recarregou");
  if (action === "trocar de página") {
    await until(() => contents.getURL() === `${origin}/board`, "não trocou de página");
  }
  if (action === "botão de entrar") {
    await until(() => contents.getURL().startsWith("data:") && state, "não chegou à espera");
  }
  if (action === "fechar a janela") await until(() => win.isDestroyed(), "não fechou");
  if (action === "volta do login") {
    await until(() => hits.includes("/desktop/exchange") && pageLoads() === 2, "não entrou");
  }
  await sleep(300);
  expect(asked === 1, "perguntou duas vezes");
  console.log("CASO OK");
  app.exit(0);
}
