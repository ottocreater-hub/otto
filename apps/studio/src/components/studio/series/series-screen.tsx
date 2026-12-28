"use client";

import { useCardUrl } from "@/components/studio/card-url";
import { SeriesView } from "./series-view";

/** Liga a tela de Séries e Modelos ao "Novo cartão": o modelo vai preenchido e nada é criado até salvar. */
export function SeriesScreen() {
  const { open } = useCardUrl();
  return <SeriesView onUseTemplate={(draft) => open("new", { draft })} />;
}
