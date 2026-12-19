import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DinoApi } from "./api-client.js";
import type { Config } from "./config.js";
import type { Logger } from "./logger.js";
import { buildTools } from "./tools.js";

export const SERVER_INSTRUCTIONS =
  "Otto organizes a content creator's routine as cards on a board and calendar. Use these tools to plan videos and posts " +
  "(TikTok, YouTube, Instagram, X, LinkedIn): call list_cards first, then create_cards for a whole week, and move_card to change " +
  "stage or date. scheduled_date is the day to PUBLISH and record_date the day to RECORD: when planning a week, set both if the creator says when they record. Write card text in the creator's language. To attach an image, give add_card_image the absolute path of one image file the creator named (pasted chat images are not files). Never invent the creator's data; ask when unsure.";

export function createServer(
  config: Config,
  logger: Logger,
  api: DinoApi = new DinoApi(config),
): McpServer {
  const server = new McpServer(
    { name: "otto", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS },
  );
  for (const tool of buildTools(api, logger)) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: false, openWorldHint: false },
      },
      // O SDK já validou os argumentos contra `inputSchema` antes de chamar.
      (args: unknown) => tool.run(args as never),
    );
  }
  return server;
}
