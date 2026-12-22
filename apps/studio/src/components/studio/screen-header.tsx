"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PlusIcon } from "@/components/icons";
import { useCardUrl } from "@/components/studio/card-url";
import { LiveIndicator, PlatformFilter } from "@/components/studio/toolbar";
import { Button } from "@/components/ui/button";

/**
 * Topo do Quadro e do Calendário: título, filtro de rede e Novo. No celular o "Novo" é o botão flutuante.
 */
export function ScreenHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const t = useTranslations("studio.contents");
  const { open } = useCardUrl();
  return (
    <header className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-3">
      <h1 className="mr-auto min-w-0 text-[30px] leading-9 font-semibold tracking-[-0.022em] md:text-[34px] md:leading-10">
        {title}
      </h1>
      <LiveIndicator />
      {children}
      <PlatformFilter />
      <Button className="max-md:hidden" onClick={() => open("new")}>
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {t("new")}
      </Button>
    </header>
  );
}
