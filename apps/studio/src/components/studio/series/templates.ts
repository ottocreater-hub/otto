"use client";

import { READY_TEMPLATE_IDS, type ReadyTemplateId } from "@dino/shared/creators";
import { useTranslations } from "next-intl";
import { useCallback, useMemo } from "react";
import { parseTemplateRef, readyTemplateRef, type ScriptTemplate } from "@/lib/series/model";

export type ReadyTemplate = {
  id: ReadyTemplateId;
  ref: string;
  name: string;
  about: string;
  parts: string;
  hook: string;
  script: string;
};

/** O que um modelo leva para um cartão: os três juntos, numa gravação só. */
export type TemplateDraft = { hook: string; script: string; template_ref: string };

/** Os quatro modelos prontos, no idioma da pessoa. */
export function useReadyTemplates(): ReadyTemplate[] {
  const t = useTranslations("studio.templates.ready");
  return useMemo(
    () =>
      READY_TEMPLATE_IDS.map((id) => ({
        id,
        ref: readyTemplateRef(id),
        name: t(`${id}.name`),
        about: t(`${id}.about`),
        parts: t(`${id}.parts`),
        hook: t(`${id}.hook`),
        // Markdown com quebras de linha: vai cru, sem passar pelo formatador
        script: t.raw(`${id}.script`) as string,
      })),
    [t],
  );
}

/** O modelo de um `template_ref`, pronto ou próprio; `null` sem modelo ou com o modelo apagado. */
export function useTemplateLookup(own: readonly ScriptTemplate[]) {
  const ready = useReadyTemplates();
  return useCallback(
    (ref: string | null): { name: string; hook: string; script: string } | null => {
      const parsed = parseTemplateRef(ref);
      if (!parsed) return null;
      if (parsed.kind === "ready") return ready.find((r) => r.id === parsed.id) ?? null;
      return own.find((o) => o.id === parsed.id) ?? null;
    },
    [own, ready],
  );
}
