"use client";

import { useLocale, useTranslations } from "next-intl";
import type { RefObject } from "react";
import { DownloadLink } from "@/components/notices/download-link";
import { returnFocus } from "@/components/notices/focus";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Locale } from "@/i18n/locales";
import { APPLE_HELP } from "@/lib/desktop/apple-help";
import type { Update } from "@/lib/desktop/version";

/** "Como instalar": abre sozinha só depois do clique em Baixar; também pelo card e pelo menu Otto. */
export function InstallDialog({
  open,
  onOpenChange,
  opener,
  update,
  downloaded,
  onDownload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opener: RefObject<HTMLElement | null>;
  update: Update | null;
  downloaded: boolean;
  onDownload: () => void;
}) {
  const t = useTranslations("studio.appUpdate");
  const system = useTranslations("studio.download");
  const locale = useLocale() as Locale;
  if (!update) return null;
  const steps = update.mac ? (["mac1", "mac2", "mac3"] as const) : (["win1", "win2"] as const);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 rounded-[20px] sm:max-w-[480px] sm:p-7 desktop:max-h-[calc(100dvh-var(--strip)-2rem)]"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus(opener.current);
        }}
      >
        <DialogTitle className="pr-8 text-xl leading-7 font-semibold">
          {t("stepsTitle")}
        </DialogTitle>
        {/* Só o miolo rola: título e X ficam parados. */}
        <div className="-mx-1 mt-3 min-h-0 overflow-y-auto px-1 pb-1">
          <DialogDescription>{t("stepsLead")}</DialogDescription>
          <ol className="mt-3 space-y-2.5">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-[15px] leading-[22px]">
                <span aria-hidden="true" className="w-4 shrink-0 font-bold text-accent-foreground">
                  {`${index + 1}.`}
                </span>
                <span>{t(step)}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 border-t pt-5 text-[13px] leading-[19px]">
            <h3 className="font-semibold">
              {system(update.mac ? "macWarningTitle" : "winWarningTitle")}
            </h3>
            <p className="text-muted-foreground">
              {system(update.mac ? "macWarning" : "winWarning")}
            </p>
            {update.mac ? (
              <a
                href={APPLE_HELP[locale]}
                target="_blank"
                rel="noopener"
                className="mt-2 inline-block rounded-sm font-medium text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-solid"
              >
                {system("appleLink")}
              </a>
            ) : null}
          </div>
          <div className="mt-5 flex justify-end">
            <DownloadLink
              file={update.file}
              again={downloaded}
              variant={downloaded ? "ghost" : "default"}
              className={
                downloaded
                  ? "bg-accent text-accent-foreground hover:bg-accent/80 hover:text-accent-foreground max-sm:h-11"
                  : "max-sm:h-11"
              }
              onDownload={onDownload}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
