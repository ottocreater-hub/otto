/**
 * Séries e modelos no site: tipos, colunas e o formato de `template_ref`. O navegador lê e grava as duas tabelas
 * direto (RLS e grants por coluna). Limites: `SERIES_LIMITS` e `TEMPLATE_LIMITS` de `@dino/shared/creators`; o banco
 * responde `series_limit_reached` ou `template_limit_reached`.
 */
import { isTemplateRef, type Platform, type ReadyTemplateId } from "@dino/shared/creators";
import type { ContentCard, NewCard } from "@/lib/cards/model";

/** Dias da semana como no banco: 1 = segunda ... 7 = domingo. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export type ContentSeries = {
  id: string;
  name: string;
  platform: Platform;
  template_ref: string | null;
  weekdays: number[];
  scheduled_time: string | null;
  created_at: string;
  updated_at: string;
};
export type SeriesFields = Pick<
  ContentSeries,
  "name" | "platform" | "template_ref" | "weekdays" | "scheduled_time"
>;
export const SERIES_COLUMNS =
  "id,name,platform,template_ref,weekdays,scheduled_time,created_at,updated_at";

export type ScriptTemplate = {
  id: string;
  name: string;
  hook: string;
  script: string;
  created_at: string;
  updated_at: string;
};
export type TemplateFields = Pick<ScriptTemplate, "name" | "hook" | "script">;
export const TEMPLATE_COLUMNS = "id,name,hook,script,created_at,updated_at";

export type TemplateRef = { kind: "ready" | "own"; id: string };

export const readyTemplateRef = (id: ReadyTemplateId) => `ready:${id}`;
export const ownTemplateRef = (id: string) => `own:${id}`;

export function parseTemplateRef(ref: string | null): TemplateRef | null {
  if (!isTemplateRef(ref)) return null;
  const [kind, id] = ref.split(":") as [TemplateRef["kind"], string];
  return { kind, id };
}

/** Um dia da prévia: ou já existe (`existing`), ou será criado (`row`). */
export type WeekPlanDay =
  | { date: string; existing: ContentCard; row: null }
  | { date: string; existing: null; row: NewCard };

export type WeekPlan = {
  /** Segunda e domingo da semana que vem (`YYYY-MM-DD`). */
  start: string;
  end: string;
  days: WeekPlanDay[];
  /** Só o que falta criar: é exatamente o que se grava. Vazio = "a próxima semana já está criada". */
  rows: NewCard[];
};
