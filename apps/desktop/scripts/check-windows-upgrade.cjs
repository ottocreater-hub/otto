/**
 * Prova, numa máquina Windows descartável da esteira, que instalar a versão nova por cima da
 * publicada mantém o que o app guardou, com o app fechado e aberto.
 *
 * Uso: `node check-windows-upgrade.cjs <instalador novo> <versão nova>`
 *
 * O dado é um cookie persistente, como o da conta: uma página local o grava pela versão publicada e
 * confere que ele volta na nova. O user agent do mesmo pedido diz qual versão está rodando.
 * O instalador vai com `/S`: o aviso de "o Otto está aberto" se responde sozinho, sem ninguém ver.
 */
const { spawn, spawnSync } = require("node:child_process");
const { createHash, randomUUID } = require("node:crypto");
const { existsSync, mkdtempSync, readdirSync, writeFileSync } = require("node:fs");
const http = require("node:http");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

const INSTALLER = "Otto-windows-x64.exe";
const COOKIE = "otto_upgrade_check";
/** O Chromium grava os cookies em disco a cada 30 segundos; fechar antes disso pode perdê-los. */
const COOKIE_FLUSH_MS = 35_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(value, message) {
  if (!value) throw new Error(message);
}

async function until(test, what, timeoutMs = 60_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = test();
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`timed out: ${what}`);
}

/** Baixa o instalador da versão publicada e confere a soma publicada junto. */
async function downloadPublished(baseUrl, folder) {
  const get = async (name) => {
    const response = await fetch(`${baseUrl}/${name}`, { signal: AbortSignal.timeout(300_000) });
    check(response.ok, `could not download ${name}: HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };
  const sums = (await get("SHA256SUMS")).toString("utf8");
  const line = sums.split("\n").find((entry) => entry.trim().endsWith(INSTALLER));
  check(line, `${INSTALLER} is not in SHA256SUMS`);
  const file = await get(INSTALLER);
  const digest = createHash("sha256").update(file).digest("hex");
  check(digest === line.trim().split(/\s+/)[0], `checksum mismatch for the published ${INSTALLER}`);
  const path = join(folder, INSTALLER);
  writeFileSync(path, file);
  return path;
}

/** Faz o papel do site: guarda o que cada abertura mandou e, quando pedido, grava o cookie. */
async function startSite() {
  const site = { visits: [], plant: null };
  const server = http.createServer((request, response) => {
    const headers = { "content-type": "text/html; charset=utf-8" };
    if (request.url.split("?")[0] === "/today") {
      site.visits.push({
        userAgent: request.headers["user-agent"] ?? "",
        cookie: request.headers.cookie ?? "",
      });
      if (site.plant) {
        headers["set-cookie"] =
          `${COOKIE}=${site.plant}; Max-Age=86400; Path=/; HttpOnly; SameSite=Lax`;
      }
    }
    response.writeHead(200, headers);
    response.end("<!doctype html><title>Otto</title><p>upgrade check</p>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  site.origin = `http://127.0.0.1:${server.address().port}`;
  site.close = () => {
    server.closeAllConnections();
    server.close();
  };
  return site;
}

/**
 * A sequência, separada do Windows para dar para ensaiar em outro sistema.
 * `system` instala, abre, fecha e diz se ainda há processo do Otto.
 */
async function upgradeScenario({
  system,
  oldInstaller,
  newInstaller,
  newVersion,
  log,
  flushMs = COOKIE_FLUSH_MS,
}) {
  const site = await startSite();
  const marker = randomUUID();
  let app = null;

  const open = async () => {
    const seen = site.visits.length;
    app = system.launch(site.origin);
    await until(() => {
      check(!app.exited(), "Otto exited by itself");
      return site.visits.length > seen;
    }, "Otto did not load the page");
    // Dá tempo de a janela aparecer, para o pedido de fechar chegar a ela.
    await sleep(3000);
    const visit = site.visits.at(-1);
    return {
      version: /\bOttoDesktop\/(\S+)/.exec(visit.userAgent)?.[1],
      arch: /\bOttoArch\/(\S+)/.exec(visit.userAgent)?.[1],
      keptData: visit.cookie.includes(`${COOKIE}=${marker}`),
    };
  };
  const close = async () => {
    app.requestClose();
    await until(() => app.exited() && !system.isRunning(), "Otto did not close", 30_000);
  };
  const checkNew = (visit, when) => {
    check(visit.version === newVersion, `${when}: running ${visit.version}, not ${newVersion}`);
    check(visit.arch === system.arch, `${when}: OttoArch is ${visit.arch}, not ${system.arch}`);
    check(visit.keptData, `${when}: the data saved by the published version is gone`);
    log(`ok  ${when}: ${visit.version} (${visit.arch}) kept the data`);
  };

  try {
    system.install(oldInstaller);
    site.plant = marker;
    const first = await open();
    const oldVersion = first.version;
    check(oldVersion, "the published version did not identify itself");
    check(!first.keptData, "this machine already had test data");
    if (oldVersion === newVersion) {
      log(`::warning::published version is also ${newVersion}: this only tests a reinstall`);
    }
    await sleep(flushMs);
    await close();
    site.plant = null;
    // Sem isto, uma falha depois da atualização poderia ser um dado que nunca chegou ao disco.
    check((await open()).keptData, "the published version did not keep its own data");
    await close();
    log(`ok  published ${oldVersion} installed and saved the data`);

    system.install(newInstaller);
    checkNew(await open(), "installed over, app closed");
    await close();

    // Volta para a publicada e, desta vez, instala a nova com ela aberta.
    system.install(oldInstaller);
    const before = await open();
    check(before.version === oldVersion, `could not go back to ${oldVersion}: ${before.version}`);
    check(before.keptData, "going back to the published version lost the data");
    system.install(newInstaller);
    await until(() => app.exited(), "the installer left the old app running", 30_000);
    checkNew(await open(), "installed over, app open");
    await close();
  } finally {
    if (app && !app.exited()) app.kill();
    site.close();
  }
}

function windowsSystem() {
  const programs = join(process.env.LOCALAPPDATA, "Programs");
  const executable = () => {
    const found = readdirSync(programs, { recursive: true }).find((name) =>
      /(^|\\)Otto\.exe$/.test(name),
    );
    check(found, "Otto.exe not found after install");
    return join(programs, found);
  };
  return {
    arch: "x64",
    install(installer) {
      const run = spawnSync(installer, ["/S"], { stdio: "inherit", timeout: 300_000 });
      check(run.status === 0, `installer failed: ${run.error?.message ?? run.status}`);
      check(existsSync(executable()), "Otto.exe not found after install");
    },
    launch(origin) {
      // Sem `--user-data-dir`: é a pasta de dados de sempre que o instalador não pode apagar.
      const child = spawn(executable(), [], {
        env: { ...process.env, OTTO_APP_URL: origin },
        stdio: "ignore",
      });
      return {
        exited: () => child.exitCode !== null || child.signalCode !== null,
        // Sem `/F`, o pedido é o de fechar a janela, como o X.
        requestClose: () => spawnSync("taskkill", ["/PID", String(child.pid)]),
        kill: () => spawnSync("taskkill", ["/F", "/T", "/PID", String(child.pid)]),
      };
    },
    isRunning() {
      const list = spawnSync("tasklist", ["/FI", "IMAGENAME eq Otto.exe", "/NH"], {
        encoding: "utf8",
      });
      check(list.status === 0, "tasklist failed");
      return list.stdout.includes("Otto.exe");
    },
  };
}

async function main() {
  // Instala e desinstala de verdade e usa a pasta de dados real: nunca no computador de alguém.
  check(
    process.platform === "win32" && process.env.GITHUB_ACTIONS === "true",
    "this check only runs on the Windows machine of the workflow",
  );
  const [newInstaller, newVersion] = process.argv.slice(2);
  check(newInstaller && existsSync(newInstaller) && newVersion, "usage: <new installer> <version>");
  const repository = process.env.GITHUB_REPOSITORY;
  const oldInstaller = await downloadPublished(
    `https://github.com/${repository}/releases/latest/download`,
    mkdtempSync(join(tmpdir(), "otto-published-")),
  );
  await upgradeScenario({
    system: windowsSystem(),
    oldInstaller,
    newInstaller,
    newVersion,
    log: console.log,
  });
}

module.exports = { downloadPublished, upgradeScenario };

if (require.main === module) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exit(1);
  });
}
