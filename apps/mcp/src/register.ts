import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ConnectorKind, ToolDefinition } from "./tools";

export const SERVER_INFO = { name: "otto", version: "0.1.0" } as const;

export function serverInstructions(kind: ConnectorKind): string {
  const images =
    kind === "local"
      ? "To attach an image, give add_card_image the absolute path of one image file the creator named (pasted chat images are not files)."
      : "You cannot attach images through this connection: the creator adds them on the card page in Otto.";
  return (
    "Otto organizes a content creator's routine as cards on a board and calendar. Use these tools to plan videos and posts " +
    "(TikTok, YouTube, Instagram, X, LinkedIn): call list_cards first, then create_cards for a whole week, and move_card to change " +
    "stage or date. scheduled_date is the day to PUBLISH and record_date the day to RECORD: when planning a week, set both if the creator says when they record. Write card text in the creator's language. " +
    "scheduled_time is the optional hour to publish (HH:MM, 24-hour): set it only when the creator gives a time, on a card with a scheduled_date. " +
    "To adapt a post to other networks, create one card per network with version_of set to the original card's id and text written for that network, not a copy. " +
    'In scripts, write scene directions (camera, gestures, on-screen notes, anything not to be said aloud) as quotes, starting the line with "> ": recording mode shows them discreetly. ' +
    "When the creator tells you how a published post did, record it with update_card: result_url and result_views, result_likes, result_comments, result_saves, result_followers (new followers). " +
    "Never invent numbers: only record what the person says, without estimating or filling in zeros. Otto shows results on published cards, so if the card is in another stage, ask before moving it. " +
    "You cannot create series, script templates or a series week through this connection (the creator does that in Otto); to plan a week use create_cards. " +
    `${images} Never invent the creator's data; ask when unsure.`
  );
}

export function registerTools(server: McpServer, tools: readonly ToolDefinition[]): void {
  for (const tool of tools) {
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
}
