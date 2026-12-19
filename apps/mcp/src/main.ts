import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ConfigError, loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createServer } from "./server.js";

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    // Mensagem de configuração nunca contém o token; vai para stderr, que o Claude mostra nos logs do conector.
    const message = error instanceof ConfigError ? error.message : "Invalid configuration.";
    process.stderr.write(`dino-mcp: ${message}\n`);
    process.exit(1);
  }
  const logger = createLogger([config.token]);
  const server = createServer(config, logger);
  await server.connect(new StdioServerTransport());
  logger.info("dino_mcp_ready", { apiUrl: config.apiUrl });
}

main().catch(() => {
  process.stderr.write("dino-mcp: fatal error\n");
  process.exit(1);
});
