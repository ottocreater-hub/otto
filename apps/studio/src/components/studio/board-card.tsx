"use client";

import { ClockAlert, Sparkles, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useImagesData } from "@/components/studio/images-provider";
import { PlatformChip } from "@/components/studio/chips";
import { isRecordLate, isRecordPending } from "@/lib/cards/today";
import type { ContentCard } from "@/lib/cards/model";
import { formatShortDate } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

/** Capa do cartão (1ª imagem). Some sozinha se não carregar; a URL vencida é assinada de novo uma vez. */
function Cover({ cardId }: { cardId: string }) {
  const { coverFor, urls, requestUrl, refreshUrl } = useImagesData();
  const cover = coverFor(cardId);
  const coverId = cover?.id;
  const [hidden, setHidden] = useState(false);
  const retried = useRef(false);
  useEffect(() => {
    if (coverId) requestUrl(coverId);
  }, [coverId, requestUrl]);
  const url = coverId ? urls[coverId] : undefined;
  if (!cover || !url || hidden) return null;
  return (
    <div className="relative -mx-3 -mt-3 mb-2 h-28 overflow-hidden rounded-t-md bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage; sem next/image */}
      <img
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        className="size-full object-cover"
        onError={async () => {
          if (retried.current) {
            setHidden(true);
            return;
          }
          retried.current = true;
          if (!(await refreshUrl(cover.id))) setHidden(true);
        }}
      />
    </div>
  );
}

/** Conteúdo visual do cartão do quadro (usado na coluna e no DragOverlay). Texto sempre escapado. */
export function BoardCardBody({ card, today }: { card: ContentCard; today: string }) {
  const t = useTranslations("studio.card");
  const tToday = useTranslations("studio.today");
  const locale = useLocale();
  const overdue =
    card.scheduled_date !== null && card.scheduled_date < today && card.status !== "published";
  return (
    <>
      <Cover cardId={card.id} />
      <div className="flex items-center justify-between gap-2">
        <PlatformChip platform={card.platform} />
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {card.source === "mcp" ? (
            <span title={t("viaClaude")} className="inline-flex">
              <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
              <span className="sr-only">{t("viaClaude")}</span>
            </span>
          ) : null}
          {card.scheduled_date ? (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                overdue && "font-medium text-destructive",
              )}
              title={overdue ? t("overdue") : undefined}
            >
              {overdue ? <ClockAlert aria-hidden="true" className="size-3.5" /> : null}
              {formatShortDate(card.scheduled_date, locale)}
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-sm leading-5 font-medium break-words">{card.title}</p>
      {card.record_date && isRecordPending(card) ? (
        <p
          className={cn(
            "mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground",
            isRecordLate(card, today) && "font-medium text-amber-700 dark:text-amber-400",
          )}
        >
          <Video aria-hidden="true" className="size-3.5" />
          {tToday("tagRecord")} {formatShortDate(card.record_date, locale)}
        </p>
      ) : null}
      {card.hook ? (
        <p className="mt-1 line-clamp-2 text-xs leading-4 text-muted-foreground italic break-words">
          {card.hook}
        </p>
      ) : null}
    </>
  );
}
