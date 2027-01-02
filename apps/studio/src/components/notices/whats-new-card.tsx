"use client";

import { useTranslations } from "next-intl";
import { OttoMascot } from "@/components/brand/otto-mascot";
import { CloseIcon } from "@/components/icons";
import { useNotices } from "@/components/notices/notices-provider";
import { WHATS_NEW_ICONS } from "@/components/notices/whats-new-icons";
import { Button } from "@/components/ui/button";
import type { Entry } from "@/lib/whats-new/entries";
import { cn } from "@/lib/utils";

/** "O que há de novo", no alto de Hoje. Marca como visto só ao fechar ou ao abrir os detalhes. */
export function WhatsNewCard() {
  const t = useTranslations("studio.whatsNew");
  const notices = useNotices();
  if (!notices || notices.card !== "whatsNew" || !notices.news) return null;

  const entry: Entry = notices.news;
  const text = (key: string) => t(key as Parameters<typeof t>[0]);
  // Novidade de um item só vem com o mascote: uma coluna, e o texto aparece também no celular.
  const mascot = entry.items.some((item) => item.mascot);

  return (
    <section aria-labelledby="whats-new" className="rounded-[16px] bg-muted p-4 sm:px-6 sm:py-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id="whats-new" className="text-[17px] leading-6 font-semibold tracking-[-0.01em]">
          {t("title")}
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("close")}
          className="-my-1 -mr-2 shrink-0 text-muted-foreground max-sm:-my-2.5 max-sm:-mr-2.5 max-sm:size-11"
          onClick={notices.closeNews}
        >
          <CloseIcon aria-hidden="true" className="size-4" />
        </Button>
      </div>
      <ul className={cn("mt-3 grid gap-y-2 sm:gap-x-8 sm:gap-y-3", !mascot && "sm:grid-cols-2")}>
        {entry.items.map((item) => {
          const Icon = item.icon ? WHATS_NEW_ICONS[item.icon] : null;
          const base = `entries.${entry.id}.${item.key}`;
          return (
            <li key={item.key} className={cn("flex", item.mascot ? "gap-3 sm:gap-4" : "gap-2.5")}>
              {item.mascot ? (
                <OttoMascot pose="hero" decorative className="size-14 sm:size-18" sizes="72px" />
              ) : Icon ? (
                <Icon aria-hidden="true" className="mt-px size-4.5 shrink-0 text-primary" />
              ) : null}
              <div className="min-w-0">
                <p className="text-sm leading-5 font-medium sm:font-semibold">
                  {text(`${base}.title`)}
                </p>
                <p
                  className={cn(
                    "text-[13px] leading-[18px] text-muted-foreground",
                    !item.mascot && "max-sm:hidden",
                  )}
                >
                  {text(`${base}.text`)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <Button
        variant="link"
        size="sm"
        className="mt-3 h-auto px-0 max-sm:mt-1 max-sm:-mb-2 max-sm:h-11"
        onClick={notices.openNewsDetails}
      >
        {t("details")}
      </Button>
    </section>
  );
}
