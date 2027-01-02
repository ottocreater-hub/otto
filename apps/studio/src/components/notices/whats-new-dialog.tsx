"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRef, type RefObject } from "react";
import { returnFocus } from "@/components/notices/focus";
import { WHATS_NEW_ICONS } from "@/components/notices/whats-new-icons";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Entry } from "@/lib/whats-new/entries";
import { formatEntryDate } from "@/lib/whats-new/rules";

const GROUPS = ["new", "improved"] as const;

/** Detalhes das novidades: a do card, ou todas (da mais nova para a mais antiga) pelo menu Otto. */
export function WhatsNewDialog({
  open,
  onOpenChange,
  opener,
  entries,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opener: RefObject<HTMLElement | null>;
  entries: readonly Entry[];
}) {
  const t = useTranslations("studio.whatsNew");
  const locale = useLocale();
  const text = (key: string) => t(key as Parameters<typeof t>[0]);
  /** Fechada por um link: a tela nova cuida do foco. */
  const leaving = useRef(false);
  const single = entries.length === 1 ? entries[0] : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...(single ? {} : { "aria-describedby": undefined })}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 rounded-[20px] sm:max-w-[480px] sm:p-7 desktop:max-h-[calc(100dvh-var(--strip)-2rem)]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!leaving.current) returnFocus(opener.current);
          leaving.current = false;
        }}
      >
        <DialogTitle className="pr-8 text-xl leading-7 font-semibold">{t("title")}</DialogTitle>
        {single ? (
          <DialogDescription className="text-[13px] leading-[18px]">
            {formatEntryDate(single.date, locale)}
          </DialogDescription>
        ) : null}
        {/* Só o miolo rola: título e X ficam parados. */}
        <div className="-mx-1 mt-4 min-h-0 space-y-6 overflow-y-auto px-1 pb-1">
          {entries.map((entry) => (
            <div key={entry.id} className="space-y-4">
              {single ? null : (
                <h3 className="text-[13px] leading-[18px] text-muted-foreground">
                  {formatEntryDate(entry.date, locale)}
                </h3>
              )}
              {GROUPS.map((group) => {
                const items = entry.items.filter((item) => item.group === group);
                if (items.length === 0) return null;
                const Heading = single ? "h3" : "h4";
                return (
                  <div key={group}>
                    <Heading className="text-[13px] leading-[18px] font-semibold text-muted-foreground">
                      {t(group)}
                    </Heading>
                    <ul className="mt-2 space-y-4">
                      {items.map((item) => {
                        const Icon = item.icon ? WHATS_NEW_ICONS[item.icon] : null;
                        const base = `entries.${entry.id}.${item.key}`;
                        return (
                          <li key={item.key} className="flex gap-2.5">
                            {Icon ? (
                              <Icon
                                aria-hidden="true"
                                className="mt-px size-4.5 shrink-0 text-primary"
                              />
                            ) : null}
                            <div className="min-w-0 text-sm leading-5">
                              <p className="font-semibold">{text(`${base}.title`)}</p>
                              <p className="text-muted-foreground">
                                {text(`${base}.text`)}
                                {item.more ? ` ${text(`${base}.more`)}` : null}
                              </p>
                              {item.href ? (
                                <Link
                                  href={item.href}
                                  className="mt-1 inline-block rounded-sm font-medium text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-solid max-sm:py-2.5"
                                  onClick={() => {
                                    leaving.current = true;
                                    onOpenChange(false);
                                  }}
                                >
                                  {text(`${base}.action`)}
                                </Link>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
