"use client";

import { SERIES_LIMITS } from "@otto/shared/creators";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { usePreferredPlatform } from "@/components/onboarding/onboarding-provider";
import { Field, PlatformSelect } from "@/components/studio/card-editor";
import { TimeField } from "@/components/studio/time-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { addDays } from "@/lib/cards/calendar";
import type { Platform } from "@/lib/cards/model";
import {
  ownTemplateRef,
  WEEKDAYS,
  type ContentSeries,
  type ScriptTemplate,
  type SeriesFields,
} from "@/lib/series/model";
import { retrySafeCreate, settleClosed } from "@/lib/series/retry-safe";
import { seriesTable } from "@/lib/series/store";
import { localDate, upperFirst } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { daysKey, sameSeries } from "./series-fields";
import { useReadyTemplates } from "./templates";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

const NONE = "none";

export const FORM_DIALOG =
  "max-h-[calc(100svh-2rem)] overflow-y-auto max-sm:p-4 sm:max-w-[520px] motion-reduce:animate-none! *:min-w-0";

/**
 * Nova série ou edição. Montado a cada abertura (`key`): o estado começa da série recebida.
 * Fechar com algo digitado pergunta antes.
 */
export function SeriesFormDialog({
  open,
  series,
  known,
  templates,
  templatesReady,
  onSaved,
  onUnconfirmed,
  onClose,
  onCloseFocus,
}: {
  open: boolean;
  /** `null` = série nova. */
  series: ContentSeries | null;
  /** Ids que já existem: para reconhecer a que chegou quando a resposta se perde. */
  known: readonly string[];
  templates: readonly ScriptTemplate[];
  templatesReady: boolean;
  onSaved: (row: ContentSeries) => void;
  /** Fechou sem saber se salvou: quem mostra a lista relê. */
  onUnconfirmed: () => void;
  onClose: () => void;
  onCloseFocus: () => void;
}) {
  const t = useTranslations("studio.series");
  const tc = useTranslations("studio.card");
  const locale = useLocale();
  const ready = useReadyTemplates();
  const preferred = usePreferredPlatform();

  const [start] = useState<SeriesFields>(() => ({
    name: series?.name ?? "",
    platform: series?.platform ?? preferred,
    template_ref: series?.template_ref ?? null,
    weekdays: series?.weekdays ?? [],
    scheduled_time: series?.scheduled_time ?? null,
  }));
  const [name, setName] = useState(start.name);
  const [platform, setPlatform] = useState<Platform>(start.platform);
  const [templateRef, setTemplateRef] = useState(start.template_ref);
  const [days, setDays] = useState<number[]>(start.weekdays);
  const [time, setTime] = useState(start.scheduled_time);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [create] = useState(() => retrySafeCreate(seriesTable, known, sameSeries));
  const nameInput = useRef<HTMLInputElement>(null);
  // onde a pessoa estava, para "Continuar escrevendo" voltar para lá
  const writingAt = useRef<Element | null>(null);
  function ask() {
    writingAt.current = document.activeElement;
    setAsking(true);
  }

  // fechou pela mão da pessoa: a resposta que ainda vier não mexe no que estiver aberto
  const left = useRef(false);

  function leave() {
    left.current = true;
    if (create.unsure()) onUnconfirmed();
    onClose();
  }

  const dirty =
    name !== start.name ||
    platform !== start.platform ||
    templateRef !== start.template_ref ||
    time !== start.scheduled_time ||
    daysKey(days) !== daysKey(start.weekdays);
  useUnsavedWork({
    pending: () => open && dirty,
    text: () => (name.trim() ? `${t("name")}: ${name.trim()}` : ""),
  });
  const noName = name.trim() === "";
  const noDay = days.length === 0;

  // modelo que a série aponta e não existe mais: fica marcado até a pessoa escolher outro
  const gone =
    templateRef !== null &&
    templatesReady &&
    !ready.some((r) => r.ref === templateRef) &&
    !templates.some((o) => ownTemplateRef(o.id) === templateRef);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (noName) return nameInput.current?.focus();
    if (noDay) return document.getElementById("series-day-1")?.focus();
    const fields: SeriesFields = {
      name: name.trim(),
      platform,
      template_ref: templateRef,
      weekdays: [...days].sort((a, b) => a - b),
      scheduled_time: time,
    };
    setBusy(true);
    setError(null);
    const result = series ? await seriesTable.update(series.id, fields) : await create(fields);
    if (left.current) return settleClosed(result, onSaved, onUnconfirmed);
    setBusy(false);
    if (result.ok) {
      onSaved(result.row);
      onClose();
      return;
    }
    setError(t(result.reason === "failed" ? "error" : result.reason));
  }

  const long = new Intl.DateTimeFormat(locale, { weekday: "long" });
  const narrow = new Intl.DateTimeFormat(locale, { weekday: "narrow" });

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) return;
          if (dirty) ask();
          else leave();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className={FORM_DIALOG}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            onCloseFocus();
          }}
        >
          <DialogTitle className="text-xl font-semibold tracking-[-0.014em]">
            {series ? t("edit") : t("new")}
          </DialogTitle>
          <DialogDescription className={cn(!series && "sr-only")}>
            {series ? t("editNote") : t("text")}
          </DialogDescription>
          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <Field id="series-name" label={t("name")}>
              <Input
                id="series-name"
                ref={nameInput}
                autoFocus
                className="h-11"
                maxLength={SERIES_LIMITS.name}
                placeholder={t("namePh")}
                value={name}
                aria-invalid={tried && noName}
                aria-describedby={tried && noName ? "series-name-error" : undefined}
                onChange={(e) => setName(e.target.value)}
              />
              {tried && noName ? (
                <p id="series-name-error" role="alert" className="text-xs text-destructive">
                  {t("needName")}
                </p>
              ) : null}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="series-platform" label={t("platform")}>
                <PlatformSelect id="series-platform" value={platform} onChange={setPlatform} />
              </Field>
              <Field id="series-template" label={t("template")}>
                <Select
                  value={templateRef ?? NONE}
                  onValueChange={(v) => setTemplateRef(v === NONE ? null : v)}
                >
                  <SelectTrigger
                    id="series-template"
                    className="w-full min-w-0 data-[size=default]:h-11 max-[360px]:gap-1 max-[360px]:px-2"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("noTemplate")}</SelectItem>
                    {gone ? <SelectItem value={templateRef}>{t("templateGone")}</SelectItem> : null}
                    {templates.length > 0 ? (
                      <SelectGroup>
                        <SelectLabel>
                          <TemplatesLabel name="mine" />
                        </SelectLabel>
                        {templates.map((o) => (
                          <SelectItem key={o.id} value={ownTemplateRef(o.id)}>
                            {o.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ) : null}
                    <SelectGroup>
                      <SelectLabel>
                        <TemplatesLabel name="readyTitle" />
                      </SelectLabel>
                      {ready.map((r) => (
                        <SelectItem key={r.id} value={r.ref}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <div className="grid gap-1.5">
              <span id="series-days" className="text-sm leading-none font-medium">
                {t("days")}
              </span>
              <div
                role="group"
                aria-labelledby="series-days"
                aria-describedby={tried && noDay ? "series-days-error" : undefined}
                className="flex gap-1 sm:gap-1.5"
              >
                {WEEKDAYS.map((w) => {
                  // 1º de janeiro de 2024 foi uma segunda
                  const date = localDate(addDays("2024-01-01", w - 1));
                  return (
                    <Toggle
                      key={w}
                      id={`series-day-${w}`}
                      pressed={days.includes(w)}
                      aria-label={upperFirst(long.format(date), locale)}
                      onPressedChange={(on) =>
                        setDays((prev) => (on ? [...prev, w] : prev.filter((d) => d !== w)))
                      }
                      className="aspect-square h-auto max-w-[42px] min-w-0 flex-1 rounded-full bg-secondary p-0 hover:bg-secondary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary data-[state=on]:hover:text-primary-foreground sm:size-9.5 sm:flex-none"
                    >
                      <span aria-hidden="true">{upperFirst(narrow.format(date), locale)}</span>
                    </Toggle>
                  );
                })}
              </div>
              {tried && noDay ? (
                <p id="series-days-error" role="alert" className="text-xs text-destructive">
                  {t("needDay")}
                </p>
              ) : null}
            </div>
            <div className="grid justify-items-start gap-1.5">
              <span className="text-sm leading-none font-medium">{t("time")}</span>
              <TimeField value={time} onChange={setTime} />
            </div>
            {error ? (
              <p role="alert" className="text-[13px] leading-[18px] text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="xl"
                onClick={() => (dirty ? ask() : leave())}
              >
                {tc("cancel")}
              </Button>
              <Button type="submit" size="xl" disabled={busy}>
                {busy ? tc("saving") : series ? t("save") : t("create")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={series ? t("discardChanges") : t("discardTitle")}
        text={tc("discardText")}
        cancel={tc("discardCancel")}
        confirm={tc("discardConfirm")}
        onConfirm={() => {
          writingAt.current = null;
          leave();
        }}
        onCloseFocus={() => {
          const back = writingAt.current;
          if (back instanceof HTMLElement && back.isConnected) back.focus();
        }}
      />
    </>
  );
}

function TemplatesLabel({ name }: { name: "mine" | "readyTitle" }) {
  const t = useTranslations("studio.templates");
  return t(name);
}
