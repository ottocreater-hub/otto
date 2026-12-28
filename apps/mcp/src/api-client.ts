import { z } from "zod";
import {
  PLATFORM_LIST,
  cardImageSchema,
  cardSchema,
  dateSchema,
  type Card,
  type CardImage,
  type CardPatch,
  type NewCard,
} from "./cards";
import type { Config } from "./config";
import type { ImageFile } from "./image-file";

/**
 * Cliente da API do conector no studio (`/api/mcp/*`). O token vai só no cabeçalho `Authorization: Bearer` e nunca
 * aparece em URL, erro ou log. O processo não conhece nenhuma chave do Supabase.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind:
      "unauthorized" | "not_found" | "invalid" | "rate_limited" | "unavailable" | "bad_response",
  ) {
    super(message);
  }
}

export type ListFilter = {
  platform?: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: number;
};

const listResponse = z.object({ cards: z.array(cardSchema) });
const oneResponse = z.object({ card: cardSchema });
const imageResponse = z.object({ image: cardImageSchema.optional() });
const whoamiResponse = z.object({ today: dateSchema });

type Fetch = typeof fetch;

/** Data local do processo (fallback quando o servidor não informa `today`). */
export function localToday(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export class DinoApi {
  constructor(
    private readonly config: Config,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  /** "Hoje" segundo o servidor, para o Claude saber qual é "esta semana". Cai na data local se falhar. */
  async today(): Promise<string> {
    try {
      return whoamiResponse.parse(await this.request("GET", "/api/mcp/whoami")).today;
    } catch (error) {
      if (error instanceof ApiError && error.kind === "unauthorized") throw error;
      return localToday();
    }
  }

  async listCards(filter: ListFilter = {}): Promise<Card[]> {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined) qs.set(key, String(value));
    }
    const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
    return listResponse.parse(await this.request("GET", `/api/mcp/cards${suffix}`)).cards;
  }

  async createCard(card: NewCard): Promise<Card> {
    return oneResponse.parse(await this.request("POST", "/api/mcp/cards", card)).card;
  }

  async createCards(cards: NewCard[]): Promise<Card[]> {
    return listResponse.parse(await this.request("POST", "/api/mcp/cards/bulk", { cards })).cards;
  }

  async updateCard(id: string, patch: CardPatch): Promise<Card> {
    return oneResponse.parse(
      await this.request("PATCH", `/api/mcp/cards/${encodeURIComponent(id)}`, patch),
    ).card;
  }

  /**
   * Anexa uma imagem (já lida e conferida pelos bytes no conector) a um cartão. Corpo binário e `Content-Type` do tipo
   * detectado; o nome vai só como nome de arquivo (sem pasta), em percent-encoding por causa dos cabeçalhos HTTP.
   * O caminho local não faz parte da requisição.
   */
  async addCardImage(cardId: string, file: ImageFile): Promise<CardImage | undefined> {
    const response = await this.request(
      "POST",
      `/api/mcp/cards/${encodeURIComponent(cardId)}/images`,
      undefined,
      {
        bytes: file.bytes,
        contentType: file.mimeType,
        fileName: encodeURIComponent(file.name),
      },
    );
    return imageResponse.parse(response).image;
  }

  private async request(
    method: string,
    path: string,
    body?: unknown,
    binary?: { bytes: Buffer; contentType: string; fileName: string },
  ): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.config.apiUrl}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.config.token}`,
          accept: "application/json",
          ...(binary
            ? { "content-type": binary.contentType, "x-dino-file-name": binary.fileName }
            : body === undefined
              ? {}
              : { "content-type": "application/json" }),
        },
        body: binary
          ? new Uint8Array(binary.bytes)
          : body === undefined
            ? undefined
            : JSON.stringify(body),
        redirect: "error", // o token nunca segue um redirect para outro host
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      throw new ApiError(
        `Could not reach the Otto platform at ${this.config.apiUrl}. Is it running?`,
        "unavailable",
      );
    }
    if (res.ok) {
      try {
        return await res.json();
      } catch {
        throw new ApiError("The Otto platform returned an unreadable response.", "bad_response");
      }
    }
    throw await toApiError(res, binary ? "image" : "card");
  }
}

type ErrorBody = { error?: { code?: unknown; field?: unknown } };

/** Traduz `{ error: { code, message, field? } }` (plano §3) em texto seguro; nunca repassa a mensagem crua. */
async function toApiError(res: Response, scope: "card" | "image" = "card"): Promise<ApiError> {
  let body: ErrorBody = {};
  try {
    body = (await res.json()) as ErrorBody;
  } catch {
    // corpo vazio ou não JSON: cai no status
  }
  const code = typeof body.error?.code === "string" ? body.error.code : "";
  const rawField = body.error?.field;
  const where = typeof rawField === "string" && /^[\w.[\]]{1,80}$/.test(rawField) ? rawField : "";
  switch (code) {
    case "invalid_token":
      return new ApiError(
        "The Otto token was rejected: it is invalid or was revoked. Ask the user to create a new token on the Connect page.",
        "unauthorized",
      );
    case "card_not_found":
      return new ApiError(
        "Card not found (it may belong to another account or was deleted).",
        "not_found",
      );
    case "invalid_card":
      return new ApiError(
        `Invalid card data${where ? ` at "${where}"` : ""}. Allowed platforms: ${PLATFORM_LIST}. Allowed status: idea, script, recording, editing, published. Dates: YYYY-MM-DD. Times: HH:MM (24-hour), only on a card with a scheduled_date. version_of (only when creating) must be the id of a card of this account. result_url must start with https://; result numbers are whole, 0 or more (only when updating). Limits: title 200, hook 500, caption 5000, notes 10000, script 20000 characters.`,
        "invalid",
      );
    case "invalid_filter":
      return new ApiError(`Invalid filter${where ? ` "${where}"` : ""}.`, "invalid");
    case "rate_limited":
      return new ApiError(
        scope === "image"
          ? "Too many images attached in the last hour (limit 60). Try again later."
          : "Too many cards created by the connector in the last hour (limit 300). Try again later.",
        "rate_limited",
      );
    case "invalid_image":
    case "unsupported_type":
      return new ApiError(
        "The platform rejected the file: it is not a valid jpg, png, webp or gif image.",
        "invalid",
      );
    case "too_large":
    case "payload_too_large":
      return new ApiError("The image is larger than the 10 MB limit.", "invalid");
    case "image_limit_reached":
      return new ApiError("This card already has the maximum of 10 images.", "invalid");
    case "storage_quota_reached":
      return new ApiError(
        "The account's 500 MB of image space is full. Delete some images in Otto first.",
        "invalid",
      );
    case "card_limit_reached":
      return new ApiError("This account reached the limit of 2000 cards.", "invalid");
  }
  if (res.status === 401) {
    return new ApiError(
      "The Otto token was rejected: it is invalid or was revoked. Ask the user to create a new token on the Connect page.",
      "unauthorized",
    );
  }
  if (res.status === 429)
    return new ApiError("Too many requests. Wait a little and try again.", "rate_limited");
  if (res.status === 404) {
    return new ApiError(
      "The Otto platform did not recognize this request (is the studio up to date?).",
      "not_found",
    );
  }
  return new ApiError(`The Otto platform failed (HTTP ${res.status}).`, "unavailable");
}
