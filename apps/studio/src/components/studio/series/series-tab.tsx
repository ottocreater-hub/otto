"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useCards } from "@/components/studio/cards-provider";
import type { ContentSeries } from "@/lib/series/model";
import { seriesTable } from "@/lib/series/store";
import { ConfirmDialog } from "./confirm-dialog";
import { ListSkeleton, LoadError } from "./screen-parts";
import { SeriesFormDialog } from "./series-form-dialog";
import { seriesMenuId, SeriesList } from "./series-list";
import { useTemplateLookup } from "./templates";
import type { useSeriesList, useTemplateList } from "./use-library";
import { WeekDialog } from "./week-dialog";

/** O que está aberto por cima da lista. `open` separado: a caixa fecha com o conteúdo ainda lá. */
type Overlay =
  | { kind: "form"; key: number; row: ContentSeries | null }
  | { kind: "week"; key: number; row: ContentSeries }
  | { kind: "delete"; key: number; row: ContentSeries };

export function useSeriesOverlay() {
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [open, setOpen] = useState(false);
  /** Para onde o foco volta quando a caixa fecha. */
  const opener = useRef<HTMLElement | null>(null);
  const turn = useRef(0);

  function show(kind: Overlay["kind"], row: ContentSeries | null, from?: HTMLElement | null) {
    opener.current = from ?? (row ? document.getElementById(seriesMenuId(row.id)) : null);
    setOverlay({ kind, row, key: ++turn.current } as Overlay);
    setOpen(true);
  }

  return { overlay, open, opener, show, close: () => setOpen(false) };
}

export function SeriesTab({
  series,
  templates,
  state,
  fallbackFocus,
}: {
  series: ReturnType<typeof useSeriesList>;
  templates: ReturnType<typeof useTemplateList>;
  state: ReturnType<typeof useSeriesOverlay>;
  /** O botão "Nova série": recebe o foco quando quem abriu a caixa sumiu. */
  fallbackFocus: () => HTMLElement | null;
}) {
  const t = useTranslations("studio.series");
  const tc = useTranslations("studio.card");
  const { reload } = useCards();
  const lookup = useTemplateLookup(templates.rows);
  const { overlay, open, opener, show, close } = state;

  function focusBack() {
    // no quadro seguinte: o "..." e o botão da semana podem estar sendo trocados agora
    requestAnimationFrame(() => {
      const from = opener.current;
      if (from?.isConnected) return from.focus();
      const menu = overlay?.row && document.getElementById(seriesMenuId(overlay.row.id));
      (menu || fallbackFocus())?.focus();
    });
  }

  async function remove(row: ContentSeries) {
    if (!(await seriesTable.remove(row.id))) {
      toast(t("deleteError"));
      return;
    }
    series.drop(row.id);
    fallbackFocus()?.focus();
    // os cartões ficaram sem série: relê
    void reload();
  }

  // Só a lista troca com o estado: as caixas ficam montadas, senão o que foi digitado some.
  return (
    <>
      {series.state === "loading" ? (
        <ListSkeleton />
      ) : series.state === "error" ? (
        <LoadError message={t("loadError")} onRetry={series.retry} />
      ) : (
        <SeriesList
          series={series.rows}
          templates={templates.rows}
          templatesReady={templates.state === "ready"}
          onNew={(from) => show("form", null, from)}
          onEdit={(row) => show("form", row)}
          onDelete={(row) => show("delete", row)}
          onWeek={(row, from) => show("week", row, from)}
        />
      )}
      {overlay?.kind === "form" ? (
        <SeriesFormDialog
          key={overlay.key}
          open={open}
          series={overlay.row}
          known={series.rows.map((r) => r.id)}
          templates={templates.rows}
          templatesReady={templates.state === "ready"}
          onSaved={series.put}
          onUnconfirmed={series.recheck}
          onClose={close}
          onCloseFocus={focusBack}
        />
      ) : null}
      {overlay?.kind === "week" ? (
        <WeekDialog
          key={overlay.key}
          open={open}
          series={overlay.row}
          template={lookup(overlay.row.template_ref)}
          onClose={close}
          onCloseFocus={focusBack}
        />
      ) : null}
      {overlay?.kind === "delete" ? (
        <ConfirmDialog
          key={overlay.key}
          open={open}
          onOpenChange={(next) => !next && close()}
          title={t("deleteTitle")}
          text={t("deleteText")}
          cancel={tc("cancel")}
          confirm={t("delete")}
          onConfirm={() => void remove(overlay.row)}
          onCloseFocus={focusBack}
        />
      ) : null}
    </>
  );
}
