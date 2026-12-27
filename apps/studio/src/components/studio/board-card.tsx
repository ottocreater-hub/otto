"use client";

import { ClockIcon, SparklesIcon } from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useImagesData } from "@/components/studio/images-provider";
import { PlatformChip } from "@/components/studio/chips";
import { nextDate } from "@/lib/cards/today";
import type { ContentCard } from "@/lib/cards/model";
import { formatCardDate } from "@/lib/ui/format";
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
    <div className="relative -mx-3 -mt-3 mb-2 h-28 overflow-hidden rounded-t-lg bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage; sem next/image */}
      <img
        src={url}
        alt=""
        loading="lazy"
        draggable={false}
        className="size-full object-cover object-top"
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
  const next = nextDate(card, today);
  return (
    <>
      <Cover cardId={card.id} />
      <p className="line-clamp-3 text-sm leading-5 font-medium break-words">{card.title}</p>
      {/* A data nunca é cortada: se não couber ao lado da rede, desce para a linha de baixo. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs leading-4 text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          <PlatformChip platform={card.platform} />
          {card.source === "mcp" ? (
            <span title={t("viaClaude")} className="inline-flex shrink-0">
              <SparklesIcon aria-hidden="true" className="size-3.5 text-primary" />
              <span className="sr-only">{t("viaClaude")}</span>
            </span>
          ) : null}
        </span>
        {next ? (
          <span
            className={cn(
              "ml-auto flex items-center gap-1 whitespace-nowrap tabular-nums",
              next.late && "text-warning",
            )}
            title={next.late ? t("overdue") : undefined}
          >
            {next.late ? <ClockIcon aria-hidden="true" className="size-3.5 shrink-0" /> : null}
            {next.kind === "record" ? `${tToday("tagRecord")} ` : null}
            {formatCardDate(next.date, locale, today)}
            {next.late ? <span className="sr-only">{`. ${t("overdue")}`}</span> : null}
          </span>
        ) : null}
      </div>
    </>
  );
}
