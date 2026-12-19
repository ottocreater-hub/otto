import { z } from "zod";

/**
 * Idiomas aceitos pelo banco (`projects.authorization_locale`, `scans.locale`, `waitlist.locale`).
 * Tem de ser igual a `LOCALES` de `apps/web/src/i18n/locales.ts` (um teste da web confere).
 */
export const DB_LOCALES = ["en", "es", "pt-BR"] as const;
export type DbLocale = (typeof DB_LOCALES)[number];

/** Limite do CHECK de `projects.name` no banco. */
export const PROJECT_NAME_MAX_LENGTH = 100;

/**
 * Corpo de `POST /api/projects`.
 * - `url` é só uma string aqui: quem decide se serve é `parseTargetUrl` (e depois o DNS), na ordem
 *   definida em 7.6-5. Assim o motivo da recusa vem do enum de `@dino/shared`.
 * - `authorization` é o checkbox "I own this app or have explicit permission to test it".
 *   O handler só grava `authorization_statement_version = 'v1'` quando vier `true`.
 *   Ausente vale `false` (vira 422 `authorization_required`); tipo errado continua 400.
 */
export const CreateProjectSchema = z.object({
  name: z.string().trim().min(1).max(PROJECT_NAME_MAX_LENGTH),
  url: z.string(),
  authorization: z.boolean().default(false),
  /**
   * Idioma em que o usuário viu o texto de autorização (`v1`). Ausente = o servidor usa o idioma da requisição. Fora da lista = 400
   * (`invalid_request`, campo `authorization_locale`).
   */
  authorization_locale: z.enum(DB_LOCALES).optional(),
});
export type CreateProjectInput = z.infer<typeof CreateProjectSchema>;

/** Corpo de `POST /api/scans`. */
export const CreateScanSchema = z.object({
  project_id: z.uuid(),
});
export type CreateScanInput = z.infer<typeof CreateScanSchema>;

/** Id em rotas `/api/scans/[id]` e `/api/artifacts/[id]`. */
export const ResourceIdSchema = z.uuid();
