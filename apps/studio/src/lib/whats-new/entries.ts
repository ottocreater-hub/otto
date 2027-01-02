/**
 * As novidades, da mais antiga para a mais nova. Vão ao ar junto com o código delas.
 *
 * - `id` fica gravado na conta (`whats_new_seen`): nunca mudar nem reaproveitar.
 * - `date`: dia e hora em que a FUNÇÃO foi ao ar. Só conta criada antes dela vê o aviso.
 * - Os textos ficam em `studio.whatsNew.entries.<id>.<key>`, nos 3 idiomas: `title`, `text` e, quando houver,
 *   `action` (nome do link para `href`) e `more` (frase que só aparece nos detalhes).
 */
export const WHATS_NEW = [
  {
    id: "2026-12-28",
    date: "2026-12-28T12:51:00-03:00",
    items: [
      { key: "series", group: "new", icon: "series", href: "/series" },
      { key: "templates", group: "new", icon: "templates", href: "/series?tab=templates" },
      { key: "numbers", group: "new", icon: "numbers", href: "/numbers" },
      { key: "photos", group: "improved", icon: "photos", more: true },
    ],
  },
  {
    id: "2027-01-01",
    date: "2027-01-01T18:13:00-03:00",
    // Um item só, com o mascote no lugar do ícone.
    items: [{ key: "google", group: "new", mascot: true, more: true }],
  },
] as const satisfies readonly Entry[];

export type Entry = {
  id: string;
  date: string;
  items: readonly {
    key: string;
    group: "new" | "improved";
    icon?: "series" | "templates" | "numbers" | "photos";
    mascot?: boolean;
    href?: string;
    more?: boolean;
  }[];
};

export type EntryId = (typeof WHATS_NEW)[number]["id"];
