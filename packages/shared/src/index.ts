/**
 * @otto/shared: ponto de entrada seguro para o browser.
 * Nada aqui pode importar módulos só de Node (dns, fs, net): o ESLint (`no-restricted-imports`) barra esses imports.
 */
export const PRODUCT_NAME = "Otto";

export * from "./creators";

// Tipos do banco, gerados por `pnpm db:types` (não editar à mão).
export type { Database, Json } from "./db.types";
