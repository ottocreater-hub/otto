"use client";

import { TEMPLATE_LIMITS } from "@otto/shared/creators";
import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";
import { CloseIcon } from "@/components/icons";
import { ScriptEditor } from "@/components/studio/script-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { ScriptTemplate, TemplateFields } from "@/lib/series/model";
import { retrySafeCreate, settleClosed } from "@/lib/series/retry-safe";
import { templatesTable } from "@/lib/series/store";
import { ConfirmDialog } from "./confirm-dialog";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

/** O mesmo painel solto da ficha do cartão (`card-sheet.tsx`). */
const PANEL =
  "outline-none gap-0 duration-[250ms] ease-[var(--ease-otto)] motion-reduce:animate-none! data-[side=right]:w-full data-[side=right]:border-l-0 data-[side=right]:sm:inset-y-3 data-[side=right]:sm:right-3 data-[side=right]:sm:h-auto data-[side=right]:sm:w-[520px] data-[side=right]:sm:max-w-[calc(100%-1.5rem)] sm:rounded-[20px] desktop:max-sm:data-[side=right]:top-(--strip) desktop:max-sm:data-[side=right]:h-auto desktop:data-[side=right]:sm:top-[calc(var(--strip)+12px)] desktop:sm:rounded-[16px]";

export const sameTemplate = (row: ScriptTemplate, fields: TemplateFields) =>
  row.name === fields.name && row.hook === fields.hook && row.script === fields.script;

/**
 * Novo modelo ou edição: só nome, gancho e roteiro. Montado a cada abertura (`key`).
 * Fechar com algo digitado pergunta antes.
 */
export function TemplateSheet({
  open,
  template,
  known,
  onSaved,
  onUnconfirmed,
  onClose,
  onCloseFocus,
}: {
  open: boolean;
  /** `null` = modelo novo. */
  template: ScriptTemplate | null;
  /** Ids que já existem: para reconhecer o que chegou quando a resposta se perde. */
  known: readonly string[];
  onSaved: (row: ScriptTemplate) => void;
  /** Fechou sem saber se salvou: quem mostra a lista relê. */
  onUnconfirmed: () => void;
  onClose: () => void;
  onCloseFocus: () => void;
}) {
  const t = useTranslations("studio.templates");
  const tc = useTranslations("studio.card");
  const tm = useTranslations("common");
  const ts = useTranslations("studio.series");

  const [start] = useState<TemplateFields>(() => ({
    name: template?.name ?? "",
    hook: template?.hook ?? "",
    script: template?.script ?? "",
  }));
  const [name, setName] = useState(start.name);
  const [hook, setHook] = useState(start.hook);
  const [script, setScript] = useState(start.script);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [create] = useState(() => retrySafeCreate(templatesTable, known, sameTemplate));
  const nameInput = useRef<HTMLInputElement>(null);
  const writingAt = useRef<Element | null>(null);

  const dirty = name !== start.name || hook !== start.hook || script !== start.script;
  useUnsavedWork({
    pending: () => open && dirty,
    text: () =>
      [
        name.trim() ? `${t("name")}: ${name.trim()}` : "",
        hook.trim() ? `${tc("hook")}:\n${hook}` : "",
        script.trim() ? `${tc("script")}:\n${script}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
  });
  const noName = name.trim() === "";
  const noText = hook.trim() === "" && script.trim() === "";

  // fechou pela mão da pessoa: a resposta que ainda vier não mexe no que estiver aberto
  const left = useRef(false);

  function leave() {
    left.current = true;
    if (create.unsure()) onUnconfirmed();
    onClose();
  }

  function requestClose() {
    if (!dirty) return leave();
    writingAt.current = document.activeElement;
    setAsking(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (noName) return nameInput.current?.focus();
    if (noText) return document.getElementById("template-hook")?.focus();
    const fields: TemplateFields = { name: name.trim(), hook, script };
    setBusy(true);
    setError(null);
    const result = template
      ? await templatesTable.update(template.id, fields)
      : await create(fields);
    if (left.current) return settleClosed(result, onSaved, onUnconfirmed);
    setBusy(false);
    if (result.ok) {
      onSaved(result.row);
      onClose();
      return;
    }
    if (result.reason === "limit") setError(t("limit"));
    else setError(ts(result.reason === "failed" ? "error" : "unconfirmed"));
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => !next && requestClose()}>
        <SheetContent
          showCloseButton={false}
          overlayClassName="bg-transparent duration-[250ms] dark:bg-black/30"
          className={PANEL}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            onCloseFocus();
          }}
        >
          <div className="flex h-16 shrink-0 items-center gap-1 pr-3 pl-7">
            <SheetTitle className="mr-auto text-xl font-semibold tracking-[-0.014em]">
              {template ? t("edit") : t("new")}
            </SheetTitle>
            <SheetDescription className="sr-only">{t("saveText")}</SheetDescription>
            <Button variant="ghost" size="icon" aria-label={tm("close")} onClick={requestClose}>
              <CloseIcon aria-hidden="true" />
            </Button>
          </div>
          <form
            onSubmit={submit}
            noValidate
            className="flex flex-1 flex-col gap-5 overflow-y-auto px-7 pb-6"
          >
            <div className="grid gap-1.5">
              <Label htmlFor="template-name">{t("name")}</Label>
              <Input
                id="template-name"
                ref={nameInput}
                autoFocus
                className="h-11"
                maxLength={TEMPLATE_LIMITS.name}
                value={name}
                aria-invalid={tried && noName}
                aria-describedby={tried && noName ? "template-name-error" : undefined}
                onChange={(e) => setName(e.target.value)}
              />
              {tried && noName ? (
                <p id="template-name-error" role="alert" className="text-xs text-destructive">
                  {t("needName")}
                </p>
              ) : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="template-hook" className="text-[15px] font-semibold">
                {tc("hook")}
              </Label>
              <Textarea
                id="template-hook"
                rows={2}
                className="resize-none"
                maxLength={TEMPLATE_LIMITS.hook}
                placeholder={tc("hookPh")}
                value={hook}
                onChange={(e) => setHook(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="template-script" className="text-[15px] font-semibold">
                {tc("script")}
              </Label>
              <ScriptEditor
                id="template-script"
                label={tc("script")}
                value={script}
                max={TEMPLATE_LIMITS.script}
                placeholder={tc("scriptPh")}
                onChange={setScript}
                onBlur={() => {}}
              />
            </div>
            <div className="mt-auto flex flex-col gap-2">
              {tried && !noName && noText ? (
                <p role="alert" className="text-[13px] leading-[18px] text-destructive">
                  {t("needText")}
                </p>
              ) : error ? (
                <p role="alert" className="text-[13px] leading-[18px] text-destructive">
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="xl" disabled={busy}>
                {busy ? tc("saving") : t("save")}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={template ? ts("discardChanges") : t("discardTitle")}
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
