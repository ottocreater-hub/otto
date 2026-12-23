/** Altura do menu "/" quando há espaço (8 blocos). */
const WANTED = 256;
/** Distância até o cursor e folga até a borda da área visível. */
export const SLASH_GAP = 4;
const MARGIN = 8;

/**
 * Onde o menu "/" abre: abaixo do cursor, ou acima quando embaixo não cabe e em cima há mais espaço.
 * Tudo em pixels da janela; `areaTop` e `areaBottom` são os limites do que a pessoa enxerga.
 */
export function placeSlashMenu({
  caretTop,
  caretBottom,
  areaTop,
  areaBottom,
}: {
  caretTop: number;
  caretBottom: number;
  areaTop: number;
  areaBottom: number;
}): { above: boolean; maxHeight: number } {
  const below = areaBottom - caretBottom - SLASH_GAP - MARGIN;
  const over = caretTop - areaTop - SLASH_GAP - MARGIN;
  const above = below < WANTED && over > below;
  return { above, maxHeight: Math.max(0, Math.min(WANTED, above ? over : below)) };
}
