/**
 * Gravação da semana: o que já ocupa a vaga (`user_id, series_id, series_slot`) é ignorado, nunca sobrescrito,
 * mesmo com duas abas gravando ao mesmo tempo.
 */
import type { getCardsClient } from "@/lib/cards/client";
import { CARD_COLUMNS, type ContentCard, type NewCard } from "@/lib/cards/model";

/** Devolve só o que entrou (`[]` se já estava tudo criado); `null` só quando falha. */
export async function insertSeriesWeek(
  client: ReturnType<typeof getCardsClient>,
  rows: NewCard[],
): Promise<ContentCard[] | null> {
  if (rows.length === 0) return [];
  const { data, error } = await client
    .from("content_cards")
    .upsert(rows, {
      onConflict: "user_id,series_id,series_slot",
      ignoreDuplicates: true,
      defaultToNull: false,
    })
    .select(CARD_COLUMNS);
  if (error || !data) return null;
  return data as unknown as ContentCard[];
}
