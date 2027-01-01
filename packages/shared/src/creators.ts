/**
 * Plataforma de criadores: constantes e tipos compartilhados entre o studio (UI e API) e o conector MCP.
 * Os valores espelham o banco (enums `card_platform` e `card_status`, checks de tamanho em `content_cards`);
 * `creators.test.ts` confere os dois lados. Sem imports de Node: seguro para o browser.
 */

export const PLATFORMS = ["tiktok", "youtube", "instagram", "x", "linkedin"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Ordem do fluxo: ideia → roteiro → gravação → edição → publicado. */
export const STATUSES = ["idea", "script", "recording", "editing", "published"] as const;
export type CardStatus = (typeof STATUSES)[number];

export const CARD_SOURCES = ["web", "mcp"] as const;
export type CardSource = (typeof CARD_SOURCES)[number];

/** Limites por campo (em caracteres). O banco recusa acima disso. */
export const CARD_LIMITS = {
  title: 200,
  hook: 500,
  script: 20_000,
  caption: 5_000,
  notes: 10_000,
} as const;

/** Cartões por chamada de `create_cards` (e de `POST /api/mcp/cards/bulk`). */
export const MAX_CARDS_PER_BATCH = 50;
/** Teto de cartões por usuário e de cartões criados pelo conector por hora. */
export const MAX_CARDS_PER_USER = 2_000;
export const MAX_MCP_CARDS_PER_HOUR = 300;
export const MAX_ACTIVE_TOKENS = 10;
export const TOKEN_NAME_MAX = 60;
export const LIST_LIMIT_DEFAULT = 100;
export const LIST_LIMIT_MAX = 200;
/** Corpo máximo aceito pela API do conector. */
export const MCP_MAX_BODY_BYTES = 1_000_000;

/** Formato do token pessoal: `otto_` + 64 hex. Qualquer outra coisa nem chega ao banco. */
export const API_TOKEN_PATTERN = /^otto_[0-9a-f]{64}$/;
export const isApiToken = (value: unknown): value is string =>
  typeof value === "string" && API_TOKEN_PATTERN.test(value);

/** Hora do relógio da pessoa, sem fuso: "HH:MM" (00:00 a 23:59). O banco guarda o mesmo texto. */
export const CARD_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const isCardTime = (value: unknown): value is string =>
  typeof value === "string" && CARD_TIME_PATTERN.test(value);

/** Modelos prontos: os textos ficam em `messages/*.json` (`studio.templates.ready.<id>`). */
export const READY_TEMPLATE_IDS = ["steps", "list", "before-after", "myth"] as const;
export type ReadyTemplateId = (typeof READY_TEMPLATE_IDS)[number];

/** De onde veio o roteiro: modelo pronto (`ready:<id>`) ou próprio (`own:<uuid>`). O banco aceita o mesmo formato. */
export const TEMPLATE_REF_PATTERN = /^(?:ready:[a-z0-9-]{1,40}|own:[0-9a-f-]{36})$/;
export const isTemplateRef = (value: unknown): value is string =>
  typeof value === "string" && TEMPLATE_REF_PATTERN.test(value);

export const SERIES_LIMITS = { name: 80, perUser: 20 } as const;
export const TEMPLATE_LIMITS = { name: 80, hook: 500, script: 20_000, perUser: 50 } as const;

/** Números do resultado de um post, digitados à mão. `null` = não informado, que não é zero. */
export const RESULT_METRICS = [
  "result_views",
  "result_likes",
  "result_comments",
  "result_saves",
  "result_followers",
] as const;
export type ResultMetric = (typeof RESULT_METRICS)[number];
export const CARD_RESULT_KEYS = ["result_url", ...RESULT_METRICS] as const;
export const RESULT_LIMITS = { url: 2000, max: 1_000_000_000_000 } as const;

export type CardResults = { result_url: string | null } & Record<ResultMetric, number | null>;

/** Link do post: só `https://`, sem espaço. Devolve o texto a gravar ou `null`. Ninguém abre o link no servidor. */
export function httpsUrl(value: string | null | undefined): string | null {
  const text = value?.trim().replace(/^https:\/\//i, "https://");
  if (!text || text.length > RESULT_LIMITS.url || !/^https:\/\/\S+$/.test(text)) return null;
  try {
    return new URL(text).protocol === "https:" ? text : null;
  } catch {
    return null;
  }
}

export interface Card extends CardResults {
  id: string;
  title: string;
  platform: Platform;
  status: CardStatus;
  /** "YYYY-MM-DD" (sem hora) ou null quando fora do calendário. Nunca use `new Date(...)` direto nela. */
  scheduled_date: string | null;
  /** Dia de GRAVAR ou produzir ("YYYY-MM-DD") ou null. `scheduled_date` é o dia de PUBLICAR; não há ordem obrigatória entre os dois. */
  record_date: string | null;
  /** Hora de PUBLICAR ("HH:MM") ou null. Só existe com `scheduled_date`: sem o dia, o banco zera a hora. */
  scheduled_time: string | null;
  /** Id do cartão original quando este é a versão para outra rede; null no original. Grupo = `version_of ?? id`. */
  version_of: string | null;
  /** Série que criou o cartão, ou null (também quando a série foi apagada). Só leitura no conector. */
  series_id: string | null;
  /** Nome da série, só na lista do conector. */
  series_name?: string | null;
  /** Modelo de onde veio o roteiro (`ready:<id>` ou `own:<uuid>`), ou null. Só leitura no conector. */
  template_ref: string | null;
  hook: string;
  script: string;
  caption: string;
  notes: string;
  source: CardSource;
  created_at: string;
  updated_at: string;
}

/** Campos aceitos ao criar. `title` e `platform` são obrigatórios. */
export interface CardInput {
  title: string;
  platform: Platform;
  status?: CardStatus;
  scheduled_date?: string | null;
  record_date?: string | null;
  scheduled_time?: string | null;
  /** Só na criação. */
  version_of?: string | null;
  hook?: string;
  script?: string;
  caption?: string;
  notes?: string;
}

/** Campos aceitos ao atualizar: pelo menos um. `scheduled_date: null` tira do calendário e `record_date: null` apaga a data de gravação. */
export type CardPatch = Partial<Omit<CardInput, "version_of">> & Partial<CardResults>;

/** Campos de um cartão na entrada. `version_of` só vale na criação: não use a lista inteira para validar um update. */
export const CARD_INPUT_KEYS = [
  "title",
  "platform",
  "status",
  "scheduled_date",
  "record_date",
  "scheduled_time",
  "version_of",
  "hook",
  "script",
  "caption",
  "notes",
] as const;

/** Tipos de imagem aceitos (decididos pelo CONTEÚDO do arquivo, nunca pela extensão). SVG, HEIC e vídeo ficam fora. */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

/** Extensão do arquivo original no Storage, por tipo. A miniatura é sempre `<id>.thumb.webp`. */
export const IMAGE_EXTENSIONS: Record<ImageMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Limites das imagens dos cartões. O banco (migração `creators_card_images`) recusa acima disso. */
export const IMAGE_LIMITS = {
  /** Imagens por cartão (as pendentes contam). */
  perCard: 10,
  /** Tamanho de cada imagem, em bytes (10 MB). */
  maxBytes: 10_485_760,
  /** Teto por usuário, em bytes reais no Storage (500 MB). */
  userQuotaBytes: 524_288_000,
  /** Reservas de envio por hora e por usuário. */
  perHour: 200,
  /** Nome para exibir, em caracteres. */
  nameMax: 120,
  /** Miniatura WebP gerada no servidor: largura máxima e tamanho máximo aceito pelo banco. */
  thumbWidth: 480,
  thumbMaxBytes: 1_048_576,
  /** Pixels que o servidor aceita decodificar (proteção contra bomba de descompressão). */
  maxPixels: 50_000_000,
  /** Reserva sem arquivo concluído some depois disso. */
  pendingTtlMinutes: 15,
} as const;

/** Validade das URLs assinadas de leitura (segundos). */
export const IMAGE_URL_TTL_S = 600;

/** Bucket privado das imagens. Caminho: `<user_id>/<card_id>/<image_id>.<ext>` (+ `.thumb.webp`). */
export const IMAGE_BUCKET = "card-images";

/** Códigos de erro estáveis do envio de imagem (`{ error: { code, message } }`). */
export const IMAGE_ERROR_CODES = [
  "invalid_image",
  "unsupported_type",
  "too_large",
  "storage_quota_reached",
  "image_limit_reached",
  "card_not_found",
  "rate_limited",
  "forbidden",
  "unauthorized",
  "length_required",
  "unavailable",
] as const;
export type ImageErrorCode = (typeof IMAGE_ERROR_CODES)[number];

/** Imagem como a rota de envio e a lista do quadro entregam (sem caminho: o caminho nunca vai para a tela). */
export interface CardImage {
  id: string;
  card_id: string;
  name: string;
  mime_type: ImageMimeType;
  size_bytes: number;
  width: number;
  height: number;
  is_cover: boolean;
  position: number;
  created_at: string;
}

/** Resposta 201 de `POST /api/cards/[id]/images`. As duas URLs são assinadas por 10 min. */
export interface UploadedImage extends Omit<CardImage, "card_id"> {
  url: string;
  thumb_url: string;
}
export interface ImageUsage {
  used_bytes: number;
  limit_bytes: number;
}
export interface ImageUploadResponse {
  image: UploadedImage;
  usage: ImageUsage;
}

/** Como o conector (MCP) enxerga a imagem: só leitura, sem id, caminho nem URL. */
export interface McpCardImage {
  name: string;
  mime_type: ImageMimeType;
  size_bytes: number;
  is_cover: boolean;
}

/** Códigos de erro estáveis da API do conector (`{ error: { code, message, field? } }`). */
export const MCP_ERROR_CODES = [
  "invalid_token",
  "invalid_card",
  "invalid_filter",
  "invalid_json",
  "payload_too_large",
  "card_not_found",
  "rate_limited",
  "card_limit_reached",
  "method_not_allowed",
  "unavailable",
  // Imagens pelo MCP (POST /api/mcp/cards/{id}/images)
  "invalid_image",
  "unsupported_type",
  "too_large",
  "image_limit_reached",
  "storage_quota_reached",
  "length_required",
] as const;
export type McpErrorCode = (typeof MCP_ERROR_CODES)[number];

export interface McpErrorBody {
  error: { code: McpErrorCode; message: string; field?: string };
}

/** `YYYY-MM-DD` de calendário válido (rejeita 2027-02-30). Sem passar por `Date` no fuso local. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}
