"use client";

import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { PlusIcon } from "@/components/icons";
import { showUrl } from "@/components/studio/card-url";
import { ScreenBody } from "@/components/studio/frame";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TOUCH_TABS_LIST,
  TOUCH_TABS_TRIGGER,
} from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { PlainHeader } from "./screen-parts";
import { SeriesTab, useSeriesOverlay } from "./series-tab";
import { TemplatesTab, useTemplateOverlay } from "./templates-tab";
import type { TemplateDraft } from "./templates";
import { useSeriesList, useTemplateList } from "./use-library";

/** Séries e Modelos. A aba ativa fica no endereço (`?tab=templates`) e dá o título da tela. */
export function SeriesView({ onUseTemplate }: { onUseTemplate?: (draft: TemplateDraft) => void }) {
  const t = useTranslations("studio.series");
  const tt = useTranslations("studio.templates");
  const search = useSearchParams();
  const pathname = usePathname();
  const tab = search.get("tab") === "templates" ? "templates" : "series";
  const series = useSeriesList();
  const templates = useTemplateList();
  const seriesOverlay = useSeriesOverlay();
  const templateOverlay = useTemplateOverlay();
  const addButton = useRef<HTMLButtonElement>(null);

  const trigger = cn(TOUCH_TABS_TRIGGER, "px-4 data-active:font-semibold");

  return (
    <Tabs
      value={tab}
      // Só o endereço: pedir a tela ao servidor levaria ao login com a sessão encerrada.
      onValueChange={(v) =>
        showUrl(v === "templates" ? `${pathname}?tab=templates` : pathname, { replace: true })
      }
      className="gap-0 desktop:sm:min-h-0 desktop:sm:flex-1"
    >
      <PlainHeader title={tab === "templates" ? tt("title") : t("title")}>
        <TabsList
          aria-label={t("tabs")}
          className={cn(
            TOUCH_TABS_LIST,
            "rounded-xl p-1 group-data-horizontal/tabs:h-[42px] max-md:order-last max-md:w-full desktop:max-sm:order-last",
          )}
        >
          <TabsTrigger value="series" className={trigger}>
            {t("title")}
          </TabsTrigger>
          <TabsTrigger value="templates" className={trigger}>
            {tt("title")}
          </TabsTrigger>
        </TabsList>
        <Button
          ref={addButton}
          size="xl"
          // sem série nenhuma, o botão principal é o do meio da tela
          variant={
            tab === "series" && series.state === "ready" && series.rows.length === 0
              ? "secondary"
              : "default"
          }
          className={cn(
            "md:h-9 md:px-3 md:text-sm",
            // em 320, "Novo modelo" cabe ao lado do título
            tab === "templates" && "max-[360px]:px-4",
          )}
          disabled={(tab === "templates" ? templates : series).state !== "ready"}
          onClick={(e) =>
            tab === "templates"
              ? templateOverlay.show("form", null, e.currentTarget)
              : seriesOverlay.show("form", null, e.currentTarget)
          }
        >
          <PlusIcon aria-hidden="true" />
          {tab === "templates" ? tt("new") : t("new")}
        </Button>
      </PlainHeader>
      <ScreenBody>
        <TabsContent value="series">
          <SeriesTab
            series={series}
            templates={templates}
            state={seriesOverlay}
            fallbackFocus={() => addButton.current}
          />
        </TabsContent>
        <TabsContent value="templates">
          <TemplatesTab
            templates={templates}
            state={templateOverlay}
            onUse={onUseTemplate}
            fallbackFocus={() => addButton.current}
          />
        </TabsContent>
      </ScreenBody>
    </Tabs>
  );
}
