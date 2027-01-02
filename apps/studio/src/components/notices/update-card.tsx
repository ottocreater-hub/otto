"use client";

import { useTranslations } from "next-intl";
import { CloseIcon } from "@/components/icons";
import { DownloadLink } from "@/components/notices/download-link";
import { useNotices } from "@/components/notices/notices-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Versão nova do Otto". No pé da barra lateral; onde não há barra (zoom alto no app), no alto de Hoje.
 */
export function UpdateCard({ place }: { place: "sidebar" | "today" }) {
  const t = useTranslations("studio.appUpdate");
  const notices = useNotices();
  const update = notices?.card === "update" ? notices.update : null;
  if (!notices || !update) return null;
  const today = place === "today";
  const { downloaded } = notices;
  const button = cn("mt-2 w-full", today && "h-11");

  return (
    <section
      aria-label={t("region")}
      className={cn(
        "shrink-0 animate-in border border-primary/28 bg-accent fade-in-0 duration-150 motion-reduce:animate-none",
        // A barra lateral do app começa em 640 px: abaixo disso o card vai para Hoje.
        today ? "rounded-[16px] p-4 sm:hidden" : "mt-2 rounded-[12px] p-2.5",
      )}
    >
      <div className="flex items-start">
        <h2
          className={cn(
            "min-w-0 flex-1 font-semibold text-accent-foreground",
            today ? "self-center text-[15px] leading-[22px]" : "text-[13px] leading-[18px]",
          )}
        >
          {t("title")}
        </h2>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("close")}
          className={cn(
            "shrink-0 text-accent-foreground",
            today ? "-my-2.5 -mr-2.5 size-11" : "-my-[3px] size-6",
          )}
          onClick={notices.closeUpdate}
        >
          <CloseIcon aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
      <p className={cn("mt-1", today ? "text-sm leading-5" : "text-xs leading-[17px]")}>
        {downloaded ? t("opened") : t(update.mac ? "bodyMac" : "bodyWin")}
      </p>
      {downloaded ? (
        <Button
          data-update-how
          variant="ghost"
          size="sm"
          className={cn(button, "bg-background hover:bg-background/80")}
          onClick={(event) => notices.openInstall(event.currentTarget)}
        >
          {t("how")}
        </Button>
      ) : (
        <DownloadLink
          file={update.file}
          size="sm"
          className={button}
          onDownload={notices.download}
        />
      )}
    </section>
  );
}
