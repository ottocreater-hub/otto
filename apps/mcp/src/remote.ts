/**
 * Entrada usada pelo studio na conexão remota (`/api/mcp`). Mesmas ferramentas e mesmas mensagens do conector local,
 * sem `add_card_image`. Nada daqui (nem do que importa) pode depender do sistema de arquivos; por isso os imports sem
 * `.js`, que o Turbopack resolve.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { DinoApi } from "./api-client";
import type { Logger } from "./logger";
import { SERVER_INFO, registerTools, serverInstructions } from "./register";
import { buildCardTools } from "./tools";

export { DinoApi } from "./api-client";
export type { Logger } from "./logger";

export function createRemoteServer(api: DinoApi, logger: Logger): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: serverInstructions("remote") });
  registerTools(server, buildCardTools(api, logger, "remote"));
  return server;
}
