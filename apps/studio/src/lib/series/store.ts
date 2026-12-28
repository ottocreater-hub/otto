/** Leitura e gravação de `content_series` e `script_templates` no navegador (RLS e grants por coluna no banco). */
import { getCardsClient } from "@/lib/cards/client";
import {
  SERIES_COLUMNS,
  TEMPLATE_COLUMNS,
  type ContentSeries,
  type ScriptTemplate,
  type SeriesFields,
  type TemplateFields,
} from "./model";
import type { SaveResult } from "./retry-safe";

function table<R extends { id: string }, F extends object>(
  name: "content_series" | "script_templates",
  columns: string,
  limitError: string,
) {
  const from = () => getCardsClient().from(name);
  const saved = (result: { data: unknown; error: { message: string } | null }): SaveResult<R> => {
    if (result.data && !result.error) return { ok: true, row: result.data as R };
    return { ok: false, reason: result.error?.message.includes(limitError) ? "limit" : "failed" };
  };
  return {
    /** `null` quando a leitura falha. */
    async list(): Promise<R[] | null> {
      const { data, error } = await from().select(columns).order("created_at", { ascending: true });
      return error || !data ? null : (data as unknown as R[]);
    },
    async insert(fields: F) {
      return saved(await from().insert(fields).select(columns).single());
    },
    async update(id: string, fields: F) {
      return saved(await from().update(fields).eq("id", id).select(columns).single());
    },
    async remove(id: string): Promise<boolean> {
      const { error } = await from().delete().eq("id", id);
      return !error;
    },
  };
}

export const seriesTable = table<ContentSeries, SeriesFields>(
  "content_series",
  SERIES_COLUMNS,
  "series_limit_reached",
);

export const templatesTable = table<ScriptTemplate, TemplateFields>(
  "script_templates",
  TEMPLATE_COLUMNS,
  "template_limit_reached",
);
