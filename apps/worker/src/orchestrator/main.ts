import { ConfigError, loadConfig } from "./config";
import { createDb } from "./db";
import { createLogger } from "./logger";
import { createScanStore } from "./queue";
import { createArtifactStorage } from "./storage";
import { runWorker } from "./worker";

/**
 * Ponto de entrada do orchestrator. Falha fechada: configuração inválida impede a partida.
 * Os erros de configuração citam só o nome da variável (nunca o valor).
 */
async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : "configuração inválida";
    process.stderr.write(`orchestrator: ${message}\n`);
    process.exit(1);
  }

  const log = createLogger(config.logLevel);
  const db = createDb(config.supabaseUrl, config.supabaseSecretKey);
  const store = createScanStore(db);
  const storage = createArtifactStorage(db, config.artifactsBucket);

  const shutdown = new AbortController();
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      log.info({ event: "shutdown_requested", signal });
      shutdown.abort("shutdown");
    });
  }

  await runWorker({ config, store, storage, log }, shutdown.signal);
}

main().catch(() => {
  // Sem detalhes: a exceção pode carregar URL ou chave. O orchestrator reinicia pelo Docker.
  process.stderr.write("orchestrator: falha fatal\n");
  process.exit(1);
});
