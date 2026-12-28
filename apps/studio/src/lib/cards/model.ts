/**
 * Modelo do cartão de conteúdo no front. Os nomes são os do banco (plano da Helena): `platform`,
 * `status`, `scheduled_date`, `source`. O texto que a pessoa vê vem sempre do i18n (`studio.*`).
 * A data é um dia do calendário (`YYYY-MM-DD`), sem hora nem fuso: o cartão não "pula de dia".
 */
export const PLATFORMS = ["tiktok", "youtube", "instagram", "x", "linkedin"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const STATUSES = ["idea", "script", "recording", "editing", "published"] as const;
export type CardStatus = (typeof STATUSES)[number];

/** Limites do banco (CHECK constraints). */
export const LIMITS = {
  title: 200,
  hook: 500,
  script: 20000,
  caption: 5000,
  notes: 10000,
} as const;

/** Limite recomendado da legenda em cada rede (aviso, nunca bloqueia). Confirmar antes de divulgar. */
export const CAPTION_HINT: Record<Platform, number> = {
  tiktok: 4000,
  youtube: 5000,
  instagram: 2200,
  x: 280,
  linkedin: 3000,
};

export type ContentCard = {
  id: string;
  title: string;
  platform: Platform;
  status: CardStatus;
  /** Dia de publicar (`YYYY-MM-DD`) ou `null` quando ainda não tem data. */
  scheduled_date: string | null;
  /** Dia de gravar ou produzir (`YYYY-MM-DD`) ou `null`. */
  record_date: string | null;
  /** Hora de publicar (`HH:MM`, relógio da pessoa, sem fuso) ou `null`. Só existe com `scheduled_date`. */
  scheduled_time: string | null;
  /** Cartão original quando este é a versão para outra rede; `null` no original. */
  version_of: string | null;
  /** Série que criou o cartão; `null` sem série (ou série apagada). Só entra na criação. */
  series_id: string | null;
  /** Vaga da série (`YYYY-MM-DD`): o dia previsto ao criar, mesmo que o cartão mude de dia. Só na criação. */
  series_slot: string | null;
  /** Modelo do roteiro (`ready:<id>` ou `own:<uuid>`). Muda quando a pessoa aplica ou troca o modelo. */
  template_ref: string | null;
  /** Resultado do post, digitado à mão. `null` = não informado, que não é zero. */
  result_url: string | null;
  result_views: number | null;
  result_likes: number | null;
  result_comments: number | null;
  result_saves: number | null;
  result_followers: number | null;
  hook: string;
  script: string;
  caption: string;
  notes: string;
  position: number;
  source: "web" | "mcp";
  created_at: string;
  updated_at: string;
};

/** Campos que o navegador pode gravar (os mesmos do GRANT por coluna). */
export type CardFields = Pick<
  ContentCard,
  | "title"
  | "platform"
  | "status"
  | "scheduled_date"
  | "record_date"
  | "scheduled_time"
  | "template_ref"
  | "result_url"
  | "result_views"
  | "result_likes"
  | "result_comments"
  | "result_saves"
  | "result_followers"
  | "hook"
  | "script"
  | "caption"
  | "notes"
>;

/** Campos que só entram na criação (não há permissão de mudar depois). */
type CreateOnly = Pick<ContentCard, "version_of" | "series_id" | "series_slot">;

/**
 * O que o navegador pode mandar ao criar. Cópia para outra rede ("Adaptar") leva `template_ref`, que acompanha o
 * roteiro, mas nunca `series_id`, `series_slot` nem resultado: a vaga da série é única e o insert falharia.
 */
export type NewCard = Partial<CardFields> &
  Pick<CardFields, "title" | "platform"> &
  Partial<CreateOnly>;

export const CARD_COLUMNS =
  "id,title,platform,status,scheduled_date,record_date,scheduled_time,version_of,series_id,series_slot,template_ref,result_url,result_views,result_likes,result_comments,result_saves,result_followers,hook,script,caption,notes,position,source,created_at,updated_at";

export function isPlatform(value: unknown): value is Platform {
  return typeof value === "string" && (PLATFORMS as readonly string[]).includes(value);
}

export function isStatus(value: unknown): value is CardStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

/** Filtro por rede: lista vazia mostra todas. */
export function filterByPlatform(cards: readonly ContentCard[], platforms: readonly Platform[]) {
  return platforms.length === 0 ? [...cards] : cards.filter((c) => platforms.includes(c.platform));
}

/** `?platform=tiktok,youtube` → lista válida, sem repetidos e na ordem fixa das redes. */
export function parsePlatforms(raw: string | null | undefined): Platform[] {
  if (!raw) return [];
  const wanted = new Set(raw.split(","));
  return PLATFORMS.filter((p) => wanted.has(p));
}

/** Com hora primeiro, em ordem (`HH:MM` ordena como texto); sem hora depois. */
export function compareTime(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

/** Ordem dentro da coluna: data crescente (sem data por último), hora, depois ordem de criação. */
export function compareInColumn(a: ContentCard, b: ContentCard): number {
  if (a.scheduled_date !== b.scheduled_date) {
    if (a.scheduled_date === null) return 1;
    if (b.scheduled_date === null) return -1;
    return a.scheduled_date < b.scheduled_date ? -1 : 1;
  }
  const byTime = compareTime(a.scheduled_time, b.scheduled_time);
  if (byTime !== 0) return byTime;
  if (a.position !== b.position) return a.position - b.position;
  return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
}

/** Agrupa por coluna do quadro, sempre com todas as colunas (mesmo vazias), na ordem do fluxo. */
export function groupByStatus(cards: readonly ContentCard[]): Record<CardStatus, ContentCard[]> {
  const columns = Object.fromEntries(STATUSES.map((s) => [s, [] as ContentCard[]])) as Record<
    CardStatus,
    ContentCard[]
  >;
  for (const card of cards) columns[card.status].push(card);
  for (const s of STATUSES) columns[s].sort(compareInColumn);
  return columns;
}

/**
 * O grupo de versões de um cartão é o id do original. É o `version_of` a mandar ao criar uma cópia, mesmo cópia de
 * cópia: o insert do navegador não normaliza (só a função do conector).
 */
export function versionRoot(card: Pick<ContentCard, "id" | "version_of">): string {
  return card.version_of ?? card.id;
}

/**
 * As outras versões do mesmo conteúdo (sem o próprio cartão), na ordem fixa das redes. Pode haver mais de um cartão
 * da mesma rede no grupo: vêm todos, do mais antigo para o mais novo.
 */
export function versionsOf(card: ContentCard, cards: readonly ContentCard[]): ContentCard[] {
  const group = versionRoot(card);
  return cards
    .filter((c) => c.id !== card.id && versionRoot(c) === group)
    .sort(
      (a, b) =>
        PLATFORMS.indexOf(a.platform) - PLATFORMS.indexOf(b.platform) ||
        (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0) ||
        (a.id < b.id ? -1 : 1),
    );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id de um cartão é um UUID. Qualquer outra coisa na URL `/cards/<id>` é "não encontrado". */
export function isCardId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}
