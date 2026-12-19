import {
  CARD_LIMITS,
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

export const LIMITS = CARD_LIMITS;
export const MAX_BULK = MAX_CARDS_PER_BATCH;

/** Campos de um cartão novo (título e rede obrigatórios). */
export const newCardSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  platform: platformSchema,
  status: statusSchema.optional(),
  scheduled_date: dateSchema.nullable().optional(),
  record_date: dateSchema.nullable().optional(),
  hook: z.string().max(LIMITS.hook).optional(),
  script: z.string().max(LIMITS.script).optional(),
  caption: z.string().max(LIMITS.caption).optional(),
  notes: z.string().max(LIMITS.notes).optional(),
});

export type NewCard = z.infer<typeof newCardSchema>;
export type CardPatch = Partial<NewCard>;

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
