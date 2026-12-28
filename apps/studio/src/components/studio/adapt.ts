/** Um conteúdo em várias redes: o que criar e o que mostrar. A regra do grupo é a de `lib/cards/model`. */
import {
  CAPTION_HINT,
  PLATFORMS,
  versionRoot,
  type CardFields,
  type ContentCard,
  type NewCard,
  type Platform,
} from "@/lib/cards/model";

/** Dia e hora escolhidos para uma rede marcada. */
export type AdaptPick = { date: string | null; time: string | null };
export type AdaptPicks = Partial<Record<Platform, AdaptPick>>;

/** As redes que o diálogo lista: todas menos a do próprio cartão. */
export const otherPlatforms = (own: Platform) => PLATFORMS.filter((p) => p !== own);

/** A legenda passa do recomendado nesta rede (avisa, não impede). */
export const captionTooLong = (caption: string, platform: Platform) =>
  caption.length > CAPTION_HINT[platform];

/**
 * Um cartão por rede marcada que ainda não tem versão. Leva título, gancho, roteiro, legenda e o modelo do que está
 * na tela; notas, dia de gravar, imagens, série e resultado ficam no original. Sem dia, nunca vai hora.
 */
export function versionRows(
  card: Pick<ContentCard, "id" | "version_of" | "title">,
  draft: CardFields,
  picks: AdaptPicks,
  siblings: readonly Pick<ContentCard, "platform">[],
): NewCard[] {
  const taken = new Set(siblings.map((s) => s.platform));
  return otherPlatforms(draft.platform).flatMap((platform) => {
    const pick = picks[platform];
    if (!pick || taken.has(platform)) return [];
    return [
      {
        title: draft.title.trim() || card.title,
        platform,
        status: draft.script.trim() ? ("script" as const) : ("idea" as const),
        hook: draft.hook,
        script: draft.script,
        caption: draft.caption,
        // a origem do roteiro vai junto, para a comparação por modelo; série e resultado não
        template_ref: draft.template_ref,
        scheduled_date: pick.date,
        scheduled_time: pick.date ? pick.time : null,
        version_of: versionRoot(card),
      },
    ];
  });
}

/**
 * Relê antes de toda criação: a resposta de uma tentativa anterior pode ter se perdido com os cartões já gravados, e a
 * lista da tela ficado velha. Sem leitura, não cria. `null` é "não deu para confirmar"; lista vazia, "não faltava rede".
 */
export async function createVersions<Card, Existing>({
  flush,
  read,
  missing,
  createMany,
  sync,
}: {
  /** Salva o que está pendente no original; `false` cancela. */
  flush: () => Promise<boolean>;
  /** O grupo como está no banco agora; `null` se não deu para ler. */
  read: () => Promise<Existing[] | null>;
  /** O que ainda falta criar, dado o que o banco já tem. */
  missing: (existing: Existing[]) => NewCard[];
  createMany: (rows: NewCard[]) => Promise<Card[] | null>;
  /** Atualiza a tela quando o banco tem cartão que ela talvez não conheça. */
  sync: () => Promise<unknown>;
}): Promise<Card[] | null> {
  if (!(await flush())) return null;
  const existing = await read();
  if (!existing) return null;
  const rows = missing(existing);
  if (rows.length === 0) {
    await sync();
    return [];
  }
  const created = await createMany(rows);
  // Sem a resposta, mostra quais redes ganharam cartão.
  if (!created) await sync();
  return created;
}

type Versioned = Pick<ContentCard, "id" | "version_of" | "platform">;

const cache = new WeakMap<readonly Versioned[], Map<string, Versioned[]>>();

/**
 * As redes das outras versões, sem repetir e na ordem fixa. Para o quadro: agrupa a lista uma vez só, em vez de
 * percorrê-la inteira em cada cartão.
 */
export function siblingPlatforms(card: Versioned, cards: readonly Versioned[]): Platform[] {
  let groups = cache.get(cards);
  if (!groups) {
    groups = new Map();
    for (const c of cards) {
      const root = versionRoot(c);
      const group = groups.get(root);
      if (group) group.push(c);
      else groups.set(root, [c]);
    }
    cache.set(cards, groups);
  }
  const others = (groups.get(versionRoot(card)) ?? []).filter((c) => c.id !== card.id);
  return PLATFORMS.filter((p) => others.some((c) => c.platform === p));
}
