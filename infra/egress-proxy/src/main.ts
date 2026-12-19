/** Ponto de entrada do container `egress-proxy`. Falha fechada: configuração ruim ⇒ não sobe (exit 1). */
import { loadConfig } from "./config";
import { createFileDenialLog } from "./denial-log";
import { createProxy } from "./proxy";

const loaded = loadConfig(process.env);
if (!loaded.ok) {
  console.error(`egress-proxy: configuração recusada: ${loaded.error}`);
  process.exit(1);
}
const { config } = loaded;

const denialLog = createFileDenialLog(
  config.denialLogPath,
  (message) => console.error(`egress-proxy: ${message}`),
  { maxBytes: config.denialLogMaxBytes },
);
const server = createProxy({ config, denialLog });

server.listen(config.listenPort, config.listenHost, () => {
  console.log(
    JSON.stringify({
      event: "listening",
      host: config.listenHost,
      port: config.listenPort,
      env: config.dinoEnv,
      allowedPorts: [...config.allowedPorts],
      labCidrs: config.allowCidrs.map((cidr) => cidr.text),
    }),
  );
});

function shutdown(): void {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
