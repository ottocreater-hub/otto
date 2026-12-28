import {
  CARD_LIMITS,
  CARD_TIME_PATTERN,
  MAX_CARDS_PER_BATCH,
  PLATFORMS,
  STATUSES,
  isIsoDate,
} from "@dino/shared/creators";
import { z } from "zod";

/**
 * Formato do cartão na fronteira do conector (plano docs/planos/criadores.md §2-§4): nomes de campo e limites iguais
 * aos do banco. Constantes e limites vêm de `@dino/shared/creators`.
 */
export const platformSchema = z.enum(PLATFORMS);
/** Redes aceitas em texto, tiradas da constante compartilhada para as mensagens nunca ficarem desatualizadas. */
export const PLATFORM_LIST = PLATFORMS.join(", ");
export const statusSchema = z.enum(STATUSES);

/** Data de calendário `YYYY-MM-DD` (sem horário, sem fuso, para o dia nunca mudar). */
export const dateSchema = z
  .string()
  .refine(isIsoDate, "Use a real calendar date in the format YYYY-MM-DD");

/** Hora de publicar `HH:MM` (24 h), no relógio da pessoa, sem fuso. Só vale em cartão com dia. */
export const timeSchema = z
  .string()
  .regex(CARD_TIME_PATTERN, "Use a time in the format HH:MM, 24-hour (for example 18:30)");

export const LIMITS = CARD_LIMITS;
export const MAX_BULK = MAX_CARDS_PER_BATCH;

/** Campos de um cartão novo (título e rede obrigatórios). */
export const newCardSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  platform: platformSchema,
  status: statusSchema.optional(),
  scheduled_date: dateSchema.nullable().optional(),
  record_date: dateSchema.nullable().optional(),
  scheduled_time: timeSchema
    .nullable()
    .optional()
    .describe(
      "Hour to PUBLISH, HH:MM 24-hour (the creator's own clock), or null for none. Only on a card with a scheduled_date; only when the creator gives a time",
    ),
  version_of: z
    .string()
    .uuid()
    .optional()
    .describe(
      "Only when creating a version of an existing card for another network: the id of the original card. Write text of its own for that network",
    ),
  hook: z.string().max(LIMITS.hook).optional(),
  script: z.string().max(LIMITS.script).optional(),
  caption: z.string().max(LIMITS.caption).optional(),
  notes: z.string().max(LIMITS.notes).optional(),
});

export type NewCard = z.infer<typeof newCardSchema>;
/** `version_of` só entra na criação. */
export type CardPatch = Partial<Omit<NewCard, "version_of">>;

/** Tamanho máximo do nome de imagem na saída. */
export const IMAGE_NAME_MAX = 120;

/**
 * Nome de arquivo vem do usuário (texto não confiável) e vai para o contexto do Claude: quebras de linha e
 * caracteres de controle viram espaço e o tamanho é cortado em 120 caracteres (sem partir um par substituto).
 */
export function cleanImageName(name: string): string {
  const flat = name.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ");
  return Array.from(flat).slice(0, IMAGE_NAME_MAX).join("");
}

/** Imagem de um cartão como o Claude a vê: só nome e dados, nunca id, caminho, user_id ou URL (`.strip()` descarta o resto). */
export const cardImageSchema = z
  .object({
    name: z.string().transform(cleanImageName),
    mime_type: z.string(),
    size_bytes: z.number().int().nonnegative(),
    is_cover: z.boolean(),
  })
  .strip();

export type CardImage = z.infer<typeof cardImageSchema>;

/** Cartão devolvido pelo banco; o conector repassa ao Claude só o que importa. */
export const cardSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    platform: platformSchema,
    status: statusSchema,
    scheduled_date: dateSchema.nullable(),
    // `.default(null)`: uma API antiga não manda `record_date`.
    record_date: dateSchema.nullable().default(null),
    // Idem para hora e versões: uma API antiga não manda estes dois.
    scheduled_time: z.string().nullable().default(null),
    version_of: z.string().nullable().default(null),
    hook: z.string(),
    script: z.string(),
    caption: z.string(),
    notes: z.string(),
    source: z.enum(["web", "mcp"]),
    // `.default([])`: a API antiga não manda `images`.
    images: z.array(cardImageSchema).default([]),
  })
  .strip();

export type Card = z.infer<typeof cardSchema>;
