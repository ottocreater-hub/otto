import type { ContentSeries, SeriesFields } from "@/lib/series/model";

/** A linha tem exatamente o que o formulário mandou? (dias sem ordem; o banco guarda como recebeu) */
export function sameSeries(row: ContentSeries, fields: SeriesFields): boolean {
  return (
    row.name === fields.name &&
    row.platform === fields.platform &&
    row.template_ref === fields.template_ref &&
    row.scheduled_time === fields.scheduled_time &&
    daysKey(row.weekdays) === daysKey(fields.weekdays)
  );
}

export const daysKey = (days: readonly number[]) => [...days].sort((a, b) => a - b).join();
