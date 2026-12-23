"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PlusIcon } from "@/components/icons";
import { useCardUrl } from "@/components/studio/card-url";
import { FRAME_BAR, FRAME_TITLE } from "@/components/studio/frame";
import { LiveIndicator, PlatformFilter } from "@/components/studio/toolbar";
import { Button } from "@/components/ui/button";
import { useDesktop } from "@/hooks/use-desktop";
import { cn } from "@/lib/utils";

/**
 * Topo do Quadro e do Calendário: título, filtro de rede e Novo. No celular o "Novo" é o botão flutuante.
 * No aplicativo é a faixa da janela; entre 640 e 1024 px os botões viram ícones, e o grupo `switcher`
 * (Semana/Mês e Hoje do calendário) desce para uma segunda linha.
 */
export function ScreenHeader({
  title,
  lead,
  switcher,
}: {
  title: ReactNode;
  /** Controles colados no título (as setas do calendário). */
  lead?: ReactNode;
  switcher?: ReactNode;
}) {
  const t = useTranslations("studio.contents");
  const { open } = useCardUrl();
  const desktop = useDesktop();
  return (
    <header
      className={cn(
        "mb-6 flex flex-wrap items-center gap-x-2 gap-y-3",
        FRAME_BAR,
        "desktop:sm:**:data-[size=icon]:w-8 desktop:sm:**:data-[slot=button]:h-8 desktop:sm:**:data-[slot=button]:rounded-[8px] desktop:sm:**:data-[slot=button]:text-[13px]",
        switcher &&
          "desktop:sm:max-lg:h-auto desktop:sm:max-lg:flex-wrap desktop:sm:max-lg:gap-y-0",
      )}
    >
      <h1
        className={cn(
          "mr-auto min-w-0 text-[30px] leading-9 font-semibold tracking-[-0.022em] md:text-[34px] md:leading-10",
          FRAME_TITLE,
          "desktop:sm:truncate",
          lead && "desktop:sm:-order-2 desktop:sm:mr-0",
          switcher &&
            "desktop:sm:max-lg:h-[calc(var(--strip)-1px)] desktop:sm:max-lg:content-center",
        )}
      >
        {title}
      </h1>
      <LiveIndicator />
      {lead ? (
        <div className="flex items-center desktop:sm:-order-1 desktop:sm:mr-auto">{lead}</div>
      ) : null}
      {switcher ? (
        <div className="contents desktop:sm:flex desktop:sm:items-center desktop:sm:gap-2 desktop:sm:max-lg:order-last desktop:sm:max-lg:h-11 desktop:sm:max-lg:basis-full">
          {switcher}
        </div>
      ) : null}
      <PlatformFilter />
      <Button
        className="max-md:hidden desktop:sm:inline-flex desktop:sm:max-lg:w-8 desktop:sm:max-lg:px-0!"
        title={desktop ? t("new") : undefined}
        onClick={() => open("new")}
      >
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        <span className="desktop:sm:max-lg:sr-only">{t("new")}</span>
      </Button>
    </header>
  );
}
