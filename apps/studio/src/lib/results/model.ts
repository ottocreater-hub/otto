/**
 * Resultado do post: o que a pessoa digita e o formato da comparação. Vazio é "não informado" (`null`) em todo
 * lugar, nunca zero. O link é validado por `httpsUrl()` de `@otto/shared/creators`.
 */
import { RESULT_LIMITS } from "@otto/shared/creators";

export { httpsUrl, RESULT_METRICS, type ResultMetric } from "@otto/shared/creators";

export type ResultInput = { ok: true; value: number | null } | { ok: false };

/** Número inteiro, com ou sem separador de milhar (`12300`, `12.300`, `12,300`). Em branco vira `null`. */
export function parseResultNumber(text: string): ResultInput {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (!/^(?:\d+|[1-9]\d{0,2}([.,\s])\d{3}(?:\1\d{3})*)$/.test(trimmed)) return { ok: false };
  const value = Number(trimmed.replace(/\D/g, ""));
  return value <= RESULT_LIMITS.max ? { ok: true, value } : { ok: false };
}

export type ResultRow = {
  /** Rede, id da série ou `template_ref`. */
  key: string;
  /** Posts publicados do grupo. */
  posts: number;
  /** Quantos deles têm o número escolhido. */
  counted: number;
  /** Quantos faltam para comparar (0 quando já dá). */
  missing: number;
  /** O número do meio e a soma; `null` enquanto faltam dados. */
  median: number | null;
  total: number | null;
  best: boolean;
};

export type ResultGroup = {
  /** Do maior para o menor; quem tem poucos dados vai para o fim. */
  rows: ResultRow[];
  /** Empate no topo: ninguém é destacado. */
  tie: boolean;
};

export type ResultSummary = {
  /** `false` quando nenhum publicado tem número nenhum: tela vazia. */
  hasResults: boolean;
  byPlatform: ResultGroup;
  bySeries: ResultGroup;
  byTemplate: ResultGroup;
};
