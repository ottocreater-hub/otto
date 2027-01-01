"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { MoreIcon, TrashIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ScriptTemplate } from "@/lib/series/model";
import { ownTemplateRef } from "@/lib/series/model";
import { templatesTable } from "@/lib/series/store";
import { ConfirmDialog } from "./confirm-dialog";
import { scriptHeadings } from "./headings";
import { ListSkeleton, LoadError } from "./screen-parts";
import { TemplateSheet } from "./template-sheet";
import { useReadyTemplates, type TemplateDraft } from "./templates";
import type { useTemplateList } from "./use-library";

const menuId = (id: string) => `template-menu-${id}`;

type Overlay =
  | { kind: "form"; key: number; row: ScriptTemplate | null }
  | { kind: "delete"; key: number; row: ScriptTemplate };

export function useTemplateOverlay() {
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const turn = useRef(0);

  function show(kind: Overlay["kind"], row: ScriptTemplate | null, from?: HTMLElement | null) {
    opener.current = from ?? (row ? document.getElementById(menuId(row.id)) : null);
    setOverlay({ kind, row, key: ++turn.current } as Overlay);
    setOpen(true);
  }

  return { overlay, open, opener, show, close: () => setOpen(false) };
}

export function TemplatesTab({
  templates,
  state,
  onUse,
  fallbackFocus,
}: {
  templates: ReturnType<typeof useTemplateList>;
  state: ReturnType<typeof useTemplateOverlay>;
  /** Abre um cartão novo com o modelo. Sem ela, o botão fica desligado. */
  onUse?: (draft: TemplateDraft) => void;
  /** O botão "Novo modelo": recebe o foco quando quem abriu a caixa sumiu. */
  fallbackFocus: () => HTMLElement | null;
}) {
  const t = useTranslations("studio.templates");
  const tc = useTranslations("studio.card");
  const ts = useTranslations("studio.series");
  const ready = useReadyTemplates();
  const { overlay, open, opener, show, close } = state;

  function focusBack() {
    requestAnimationFrame(() => {
      const from = opener.current;
      if (from?.isConnected) from.focus();
      else fallbackFocus()?.focus();
    });
  }

  async function remove(row: ScriptTemplate) {
    if (!(await templatesTable.remove(row.id))) {
      toast(ts("deleteError"));
      return;
    }
    templates.drop(row.id);
    fallbackFocus()?.focus();
  }

  const renderUse = (draft: TemplateDraft) => (
    <Button
      variant="secondary"
      size="xl"
      className="text-sm md:h-9 md:px-3 dark:bg-foreground/10 dark:hover:bg-foreground/15"
      disabled={!onUse}
      onClick={() => onUse?.(draft)}
    >
      {t("use")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="templates-mine">
        <h2 id="templates-mine" className="mb-3 text-[17px] leading-6 font-semibold">
          {t("mine")}
        </h2>
        {templates.state === "loading" ? (
          <ListSkeleton />
        ) : templates.state === "error" ? (
          <LoadError message={t("loadError")} onRetry={templates.retry} />
        ) : templates.rows.length === 0 ? (
          <p className="text-[15px] leading-6 text-muted-foreground">{t("mineEmpty")}</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {templates.rows.map((row) => (
              <TemplateCard
                key={row.id}
                name={row.name}
                line={row.hook}
                structure={scriptHeadings(row.script).join(", ")}
                action={renderUse({
                  hook: row.hook,
                  script: row.script,
                  template_ref: ownTemplateRef(row.id),
                })}
                menu={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        id={menuId(row.id)}
                        variant="ghost"
                        size="icon"
                        className="-mt-1.5 -mr-1.5 max-md:size-11"
                        aria-label={t("menu", { name: row.name })}
                      >
                        <MoreIcon aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onSelect={() => show("form", row)}>
                        {t("edit")}
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => show("delete", row)}>
                        <TrashIcon aria-hidden="true" />
                        {t("delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
              />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="templates-ready">
        <h2 id="templates-ready" className="mb-3 text-[17px] leading-6 font-semibold">
          {t("readyTitle")}
        </h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {ready.map((r) => (
            <TemplateCard
              key={r.id}
              name={r.name}
              line={r.about}
              structure={r.parts}
              action={renderUse({ hook: r.hook, script: r.script, template_ref: r.ref })}
            />
          ))}
        </ul>
      </section>
      {overlay?.kind === "form" ? (
        <TemplateSheet
          key={overlay.key}
          open={open}
          template={overlay.row}
          known={templates.rows.map((r) => r.id)}
          onSaved={templates.put}
          onUnconfirmed={templates.recheck}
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
    </div>
  );
}

function TemplateCard({
  name,
  line,
  structure,
  action,
  menu,
}: {
  name: string;
  line: string;
  structure: string;
  action: ReactNode;
  menu?: ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col items-start rounded-xl border bg-card p-4">
      <div className="flex w-full items-start gap-2">
        <h3 className="min-w-0 flex-1 text-[15px] leading-6 font-semibold wrap-anywhere">{name}</h3>
        {menu}
      </div>
      {line ? (
        <p className="mt-1.5 line-clamp-2 text-sm leading-[21px] wrap-anywhere">{line}</p>
      ) : null}
      {structure ? (
        <p className="mt-1.5 text-[13px] leading-[18px] wrap-anywhere text-muted-foreground">
          {structure}
        </p>
      ) : null}
      <div className="mt-auto pt-3">{action}</div>
    </li>
  );
}
