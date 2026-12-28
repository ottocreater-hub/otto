/**
 * Comparação dos resultados (puro): só publicados, e cada número conta só os posts em que foi preenchido. Vazio não
 * é zero. A mediana é arredondada antes de ordenar, para o empate bater com o número mostrado.
 */
import type { ContentCard } from "@/lib/cards/model";
import {
  RESULT_METRICS,
  type ResultGroup,
  type ResultMetric,
  type ResultRow,
  type ResultSummary,
} from "./model";

/** Menos que isso no grupo: "Faltam dados", sem número nem destaque. */
export const MIN_POSTS = 3;

/** `sorted` em ordem crescente e não vazio. */
function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function group(
  posts: readonly ContentCard[],
  keyOf: (card: ContentCard) => string | null,
  metric: ResultMetric,
): ResultGroup {
  const buckets = new Map<string, (number | null)[]>();
  for (const card of posts) {
    const key = keyOf(card);
    if (key === null) continue;
    const values = buckets.get(key);
    if (values) values.push(card[metric]);
    else buckets.set(key, [card[metric]]);
  }
  const rows: ResultRow[] = [...buckets].map(([key, values]) => {
    const filled = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
    const enough = filled.length >= MIN_POSTS;
    return {
      key,
      posts: values.length,
      counted: filled.length,
      missing: Math.max(0, MIN_POSTS - filled.length),
      median: enough ? Math.round(median(filled)) : null,
      total: enough ? filled.reduce((sum, v) => sum + v, 0) : null,
      best: false,
    };
  });
  // mediana nunca é negativa: -1 manda quem não tem dados para o fim
  rows.sort((a, b) => (b.median ?? -1) - (a.median ?? -1) || (a.key < b.key ? -1 : 1));
  const [first, second] = rows;
  const comparable = first?.median != null && second?.median != null;
  const tie = comparable && first.median === second.median;
  if (comparable && !tie) first.best = true;
  return { rows, tie };
}

export function summarize(cards: readonly ContentCard[], metric: ResultMetric): ResultSummary {
  const published = cards.filter((c) => c.status === "published");
  return {
    hasResults: published.some((c) => RESULT_METRICS.some((m) => c[m] !== null)),
    byPlatform: group(published, (c) => c.platform, metric),
    bySeries: group(published, (c) => c.series_id, metric),
    byTemplate: group(published, (c) => c.template_ref, metric),
  };
}
