"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import type { CardFields } from "./model";

/**
 * O texto de um cartão que ainda não salvou, com o título (para achar onde colar) e o nome de cada campo. Vazio
 * quando o que falta não é texto (etapa, data).
 */
export function useCardText() {
  const tc = useTranslations("studio.card");
  const tr = useTranslations("studio.result");
  return useCallback(
    (title: string, unsaved: Partial<CardFields>): string => {
      const fields = [
        [tc("hook"), unsaved.hook],
        [tc("script"), unsaved.script],
        [tc("caption"), unsaved.caption],
        [tc("notes"), unsaved.notes],
        [tr("link"), unsaved.result_url],
        [tr("views"), unsaved.result_views],
        [tr("likes"), unsaved.result_likes],
        [tr("comments"), unsaved.result_comments],
        [tr("saves"), unsaved.result_saves],
        [tr("followers"), unsaved.result_followers],
      ] as const;
      const parts = fields.flatMap(([label, value]) =>
        value === undefined || value === null || value === "" ? [] : [`${label}:\n${value}`],
      );
      if (parts.length === 0 && !unsaved.title) return "";
      const head = (unsaved.title ?? title).trim();
      return [...(head ? [`${tc("titleLabel")}: ${head}`] : []), ...parts].join("\n\n");
    },
    [tc, tr],
  );
}
