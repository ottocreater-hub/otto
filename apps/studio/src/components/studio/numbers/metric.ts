/** A métrica vive no endereço (`?by=likes`), para voltar igual. */
import { RESULT_METRICS, type ResultMetric } from "@/lib/results/model";

type Short = "views" | "likes" | "comments" | "saves" | "followers";

/** `result_likes` vira `likes`, o nome curto do endereço e dos textos. */
export const metricParam = (metric: string): Short => metric.replace(/^result_/, "") as Short;

export function metricFromParam(value: string | null): ResultMetric {
  return RESULT_METRICS.find((m) => metricParam(m) === value) ?? "result_views";
}
