/**
 * Versão do texto de autorização. Os textos vivem em `authorization.*` (messages/*.json): o inglês é o texto
 * v1 aprovado (docs/design/textos/autorizacao-v1.md, 14/12/2026) e NÃO pode mudar nenhuma palavra (mudou, vira v2).
 * es e pt-BR são traduções de cortesia (docs/design/textos/i18n/autorizacao.md). O idioma lido fica em
 * `projects.authorization_locale`; a versão continua `v1` (o check do banco só aceita 'v1').
 */
export const AUTHORIZATION_VERSION = "v1" as const;

/** Itens do "Learn more", na ordem do texto: `authorization.more.items.<id>.lead|body`. */
export const AUTHORIZATION_ITEMS = ["permission", "visitor", "guarantee", "audit"] as const;
export type AuthorizationItemId = (typeof AUTHORIZATION_ITEMS)[number];

/** O "Learn more" em inglês, enviado pelo servidor às páginas em es e pt-BR para o link "Ver em inglês". */
export type AuthorizationEnglish = {
  title: string;
  items: { id: AuthorizationItemId; lead: string; body: string }[];
  footer: string;
};
