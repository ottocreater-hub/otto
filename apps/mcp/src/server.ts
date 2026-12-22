import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DinoApi } from "./api-client.js";
import type { Config } from "./config.js";
import { buildTools } from "./local-tools.js";
import type { Logger } from "./logger.js";
import { SERVER_INFO, registerTools, serverInstructions } from "./register.js";

export function createServer(
  config: Config,
  logger: Logger,
  api: DinoApi = new DinoApi(config),
): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: serverInstructions("local") });
  registerTools(server, buildTools(api, logger));
  return server;
}
