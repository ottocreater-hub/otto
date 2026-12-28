"use client";

import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { PlusIcon } from "@/components/icons";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import type { ContentCard } from "@/lib/cards/model";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";

/** "Outras redes" no cartão: um botão por versão (rede e etapa) e o "+ Adaptar". */
export function VersionsRow({
  siblings,
  onOpen,
  onAdapt,
  addRef,
}: {
  siblings: readonly ContentCard[];
  onOpen: (id: string) => void;
  onAdapt: () => void;
  addRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("studio.adapt");
  const tp = useTranslations("studio.platform");
  const ts = useTranslations("studio.stage");
  return (
    // O rótulo fica na altura da primeira linha de botões, não no meio deles.
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-start">
      <span
        id="card-versions"
        className="flex h-9.5 items-center text-sm text-muted-foreground max-md:h-11"
      >
        {t("row")}
      </span>
      <div
        role="group"
        aria-labelledby="card-versions"
        className="flex min-h-9.5 flex-wrap items-center gap-1.5 max-md:min-h-11"
      >
        {siblings.map((s) => {
          const label = t("openLabel", { platform: tp(s.platform), stage: ts(s.status) });
          return (
            <Button
              key={s.id}
              type="button"
              variant="secondary"
              className="h-[30px] gap-1.5 rounded-[8px] px-2 text-sm font-normal max-md:h-11 max-md:min-w-11"
              aria-label={label}
              title={label}
              onClick={() => onOpen(s.id)}
            >
              <PlatformIcon platform={s.platform} className="size-[15px]" />
              <span className="max-md:hidden">{tp(s.platform)}</span>
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", STAGE_STYLE[s.status].dot)}
              />
            </Button>
          );
        })}
        <Button
          ref={addRef}
          type="button"
          variant="ghost"
          className={cn(
            "h-9.5 gap-1 px-2 text-sm font-normal text-muted-foreground max-md:h-11",
            siblings.length > 0 && "max-md:basis-full max-md:justify-start",
          )}
          onClick={onAdapt}
        >
          <PlusIcon aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
    </div>
  );
}
