import { networkInterfaces } from "node:os";
import { chromium } from "playwright";
import { assertLocalAddress, assertNoSecretEnv, ConfigError, loadConfig } from "./config.js";
import { buildLaunchServerOptions } from "./launch-options.js";

/**
 * Entrada do container `browser` (plano 5.3). Sobe `chromium.launchServer` no IP do container na rede `control`,
 * com proxy obrigatório, sandbox do Chromium ligado e caminho WebSocket secreto. Nada aqui é logado com o segredo.
 */
async function main(): Promise<void> {
  const config = loadConfig(process.env);
  assertNoSecretEnv(process.env);
  assertLocalAddress(config.bindHost, networkInterfaces());

  const server = await chromium.launchServer(buildLaunchServerOptions(config));

  // O endpoint contém o segredo: registramos só o host e a porta.
  console.log(
    JSON.stringify({ event: "browser-server.ready", host: config.bindHost, port: config.port }),
  );

  let closing = false;
  const shutdown = (): void => {
    if (closing) return;
    closing = true;
    void server.close().finally(() => process.exit(0));
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
  server.on("close", () => process.exit(closing ? 0 : 1));
}

main().catch((error: unknown) => {
  // ConfigError nunca carrega valores; outros erros do Playwright podem trazer logs do Chromium, sem o segredo.
  let message =
    error instanceof ConfigError ? `configuração recusada: ${error.message}` : String(error);
  const secret = process.env["BROWSER_WS_PATH"];
  if (secret) message = message.split(secret).join("[redigido]");
  console.error(JSON.stringify({ event: "browser-server.fatal", message }));
  process.exit(1);
});
