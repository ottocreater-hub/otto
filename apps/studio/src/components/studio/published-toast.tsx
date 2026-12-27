"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";
import { DinoMascot } from "@/components/brand/dino-mascot";

/** Publicar comemora: o aviso traz o Otto contente. As outras etapas seguem com o aviso simples. */
export function usePublishedToast() {
  const t = useTranslations("studio.today");
  const tCard = useTranslations("studio.card");
  return useCallback(
    (title: string, undo: () => void) => {
      toast(t("publishedToast"), {
        description: title || tCard("noTitle"),
        duration: 6000,
        icon: (
          <span className="flex size-11 items-center justify-center rounded-full bg-accent">
            <DinoMascot pose="no-issues" className="size-9" sizes="36px" />
          </span>
        ),
        action: { label: t("undo"), onClick: undo },
        classNames: {
          icon: "!m-0 !mr-1.5 !size-11",
          title: "!text-[15px] !font-semibold",
          description: "line-clamp-2 !text-[13px] break-words !text-muted-foreground",
          actionButton: "!bg-transparent !text-[13px] !text-link max-md:!h-11 max-md:!px-3",
        },
      });
    },
    [t, tCard],
  );
}
