/**
 * @dino/shared: ponto de entrada seguro para o browser.
 * Nada aqui pode importar módulos só de Node (dns, fs, net). O que for Node-only
 * vai em `@dino/shared/server`. O ESLint (`no-restricted-imports`) barra esses imports fora de `src/server/**`.
 */
export const PRODUCT_NAME = "Dino";

export * from "./api";
export * from "./creators";
export * from "./ip-policy";
export * from "./sanitize";
export * from "./scan-errors";
export * from "./url-policy";

// Tipos do banco, gerados por `pnpm db:types` (não editar à mão).
export type { Database, Json } from "./db.types";
