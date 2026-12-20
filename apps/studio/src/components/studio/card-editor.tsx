"use client";

import { Sparkles, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { toast } from "sonner";
import { CardImages, DropOverlay, useCardImageDrop } from "@/components/studio/card-images";
import { useCards } from "@/components/studio/cards-provider";
import { useImagesData } from "@/components/studio/images-provider";
import { PlatformIcon } from "@/components/studio/platform-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScriptEditor } from "@/components/studio/script-editor";
import { Textarea } from "@/components/ui/textarea";
import { isDateString } from "@/lib/cards/calendar";
import {
  CAPTION_HINT,
  isPlatform,
  isStatus,
  LIMITS,
  PLATFORMS,
  STATUSES,
  type CardFields,
  type CardStatus,
  type ContentCard,
  type Platform,
} from "@/lib/cards/model";
import { formatRelative } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

export const LAST_PLATFORM_KEY = "dino.lastPlatform";
const SAVE_DELAY_MS = 800;

export type SaveState = "idle" | "saving" | "saved" | "error";
export type CardEditorHandle = { flush: () => Promise<void> };

function pick(card: ContentCard): CardFields {
  return {
    title: card.title,
    platform: card.platform,
    status: card.status,
    scheduled_date: card.scheduled_date,
    record_date: card.record_date,
    hook: card.hook,
    script: card.script,
    caption: card.caption,
    notes: card.notes,
  };
}

function sameFields(a: CardFields, b: CardFields): boolean {
  return (Object.keys(a) as (keyof CardFields)[]).every((k) => a[k] === b[k]);
}

/** Valor de uma propriedade: parece texto até o mouse passar (estilo Notion). */
const VALUE_BOX =
  "h-9 w-full rounded-md border-transparent bg-transparent px-2 shadow-none hover:bg-muted/60 dark:bg-transparent dark:hover:bg-muted/60";

export function PlatformSelect({
  value,
  onChange,
  quiet = false,
}: {
  value: Platform;
  onChange: (v: Platform) => void;
  quiet?: boolean;
}) {
  const t = useTranslations("studio");
  return (
    <Select value={value} onValueChange={(v) => isPlatform(v) && onChange(v)}>
      <SelectTrigger className={cn("w-full", quiet && VALUE_BOX)} aria-label={t("card.network")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PLATFORMS.map((p) => (
          <SelectItem key={p} value={p}>
            <PlatformIcon platform={p} />
            {t(`platform.${p}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function StatusSelect({
  value,
  onChange,
  quiet = false,
}: {
  value: CardStatus;
  onChange: (v: CardStatus) => void;
  quiet?: boolean;
}) {
  const t = useTranslations("studio");
  return (
    <Select value={value} onValueChange={(v) => isStatus(v) && onChange(v)}>
      <SelectTrigger className={cn("w-full", quiet && VALUE_BOX)} aria-label={t("card.status")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {t(`stage.${s}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DateField({
  value,
  onChange,
  label,
  quiet = false,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  label: string;
  quiet?: boolean;
}) {
  const t = useTranslations("studio.card");
  return (
    <div className="flex items-center gap-2">
      <Input
        type="date"
        aria-label={label}
        className={cn(quiet && VALUE_BOX)}
        value={value ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") onChange(null);
          else if (isDateString(v)) onChange(v);
        }}
      />
      {value ? (
        quiet ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={t("clearDate")}
            title={t("clearDate")}
            onClick={() => onChange(null)}
          >
            <X aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            {t("clearDate")}
          </Button>
        )
      ) : null}
    </div>
  );
}

export function Field({
  id,
  label,
  children,
  extra,
}: {
  id: string;
  label: string;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {extra}
      </div>
      {children}
    </div>
  );
}

/** Linha de propriedade: nome à esquerda, valor à direita. */
function PropRow({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2">
      <Label htmlFor={id} className="w-24 text-sm font-normal text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

type TextKey = "hook" | "script" | "caption" | "notes";
const TEXT_FIELDS: readonly {
  key: TextKey;
  ph: "hookPh" | "scriptPh" | "captionPh" | "notesPh";
  rows: number;
  pageRows: number;
  max: number;
}[] = [
  { key: "hook", ph: "hookPh", rows: 2, pageRows: 3, max: LIMITS.hook },
  { key: "script", ph: "scriptPh", rows: 8, pageRows: 10, max: LIMITS.script },
  { key: "caption", ph: "captionPh", rows: 3, pageRows: 3, max: LIMITS.caption },
  { key: "notes", ph: "notesPh", rows: 2, pageRows: 3, max: LIMITS.notes },
];

/**
 * Editor de um cartão existente: salva sozinho (800 ms depois de digitar, ou ao sair do campo).
 * Serve ao painel (`layout="panel"`) e à página própria (`layout="page"`); só muda a disposição.
 */
export function CardEditor({
  card,
  layout,
  onClosed,
  onSaveState,
  deleteOpen,
  onDeleteOpenChange,
  ref,
}: {
  card: ContentCard;
  layout: "panel" | "page";
  /** Depois de excluir: quem abriu decide para onde ir. */
  onClosed: () => void;
  onSaveState?: (state: SaveState) => void;
  deleteOpen?: boolean;
  onDeleteOpenChange?: (open: boolean) => void;
  ref?: Ref<CardEditorHandle>;
}) {
  const t = useTranslations("studio.card");
  const tp = useTranslations("studio.platform");
  const tcp = useTranslations("studio.cardPage");
  const locale = useLocale();
  const { update, remove } = useCards();
  const imageDrop = useCardImageDrop(card.id);
  const { imagesOf, removeForCard } = useImagesData();
  const imageCount = imagesOf(card.id).length;
  const [draft, setDraft] = useState<CardFields>(() => pick(card));
  const [external, setExternal] = useState<CardFields | null>(null);
  const [innerDelete, setInnerDelete] = useState(false);
  const confirmDelete = deleteOpen ?? innerDelete;
  const setConfirmDelete = onDeleteOpenChange ?? setInnerDelete;
  /** O que o servidor tem, até onde sabemos (inclui o que já enviamos). */
  const baseline = useRef<CardFields>(pick(card));
  const pending = useRef<Partial<CardFields>>({});
  const timer = useRef<number | null>(null);
  const draftRef = useRef(draft);
  const onSaveStateRef = useRef(onSaveState);
  useEffect(() => {
    draftRef.current = draft;
    onSaveStateRef.current = onSaveState;
  }, [draft, onSaveState]);

  const setSaveState = useCallback((state: SaveState) => {
    onSaveStateRef.current?.(state);
  }, []);

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const patch = pending.current;
    if (Object.keys(patch).length === 0) return;
    pending.current = {};
    if (typeof patch.title === "string" && patch.title.trim() === "") {
      // título vazio não é válido: volta ao último salvo
      delete patch.title;
      setDraft((d) => ({ ...d, title: baseline.current.title }));
      if (Object.keys(patch).length === 0) return;
    }
    baseline.current = { ...baseline.current, ...patch };
    setSaveState("saving");
    const ok = await update(card.id, patch);
    setSaveState(ok ? "saved" : "error");
  }, [card.id, update, setSaveState]);

  useImperativeHandle(ref, () => ({ flush }), [flush]);

  // Ao fechar ou trocar de cartão, envia o que ficou pendente.
  useEffect(() => () => void flush(), [flush]);

  function change<K extends keyof CardFields>(key: K, value: CardFields[K], immediate: boolean) {
    setDraft((d) => ({ ...d, [key]: value }));
    pending.current = { ...pending.current, [key]: value };
    if (immediate) void flush();
    else {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    }
    if (key === "platform") {
      try {
        window.localStorage.setItem(LAST_PLATFORM_KEY, String(value));
      } catch {
        /* sem armazenamento: tudo bem */
      }
    }
  }

  // Mudança vinda de fora (o Claude): se a pessoa não digitou nada, adota; senão avisa.
  useEffect(() => {
    const server = pick(card);
    if (sameFields(server, baseline.current)) return;
    const dirty =
      Object.keys(pending.current).length > 0 || !sameFields(draftRef.current, baseline.current);
    if (!dirty) {
      baseline.current = server;
      setDraft(server);
      setExternal(null);
    } else {
      setExternal(server);
    }
  }, [card]);

  function adoptExternal() {
    if (!external) return;
    pending.current = {};
    if (timer.current !== null) window.clearTimeout(timer.current);
    baseline.current = external;
    setDraft(external);
    setExternal(null);
  }

  const page = layout === "page";
  const over = draft.caption.length > CAPTION_HINT[draft.platform];
  const recordAfterPublish =
    draft.record_date !== null &&
    draft.scheduled_date !== null &&
    draft.record_date > draft.scheduled_date;

  const externalAlert = external ? (
    <Alert>
      <Sparkles aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center gap-3">
        {t("claudeUpdated")}
        <Button size="sm" variant="outline" onClick={adoptExternal}>
          {t("showNew")}
        </Button>
      </AlertDescription>
    </Alert>
  ) : null;

  const title = (
    <Textarea
      id="card-title"
      rows={1}
      maxLength={LIMITS.title}
      placeholder={t("titlePlaceholder")}
      aria-label={t("titleLabel")}
      className={cn(
        "min-h-0 shrink-0 resize-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 py-1 font-display font-semibold tracking-tight shadow-none transition-colors [field-sizing:content] focus-visible:border-primary focus-visible:ring-0 dark:bg-transparent",
        page ? "text-4xl leading-tight md:text-4xl lg:text-5xl" : "text-2xl leading-8 md:text-2xl",
      )}
      value={draft.title}
      onChange={(e) => change("title", e.target.value.replace(/\n/g, " "), false)}
      onBlur={() => void flush()}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );

  const properties = (
    <div className={cn("grid gap-1", page && "rounded-xl p-4 ring-1 ring-border/70")}>
      <PropRow id="card-status" label={t("status")}>
        <StatusSelect quiet value={draft.status} onChange={(v) => change("status", v, true)} />
      </PropRow>
      <PropRow id="card-network" label={t("network")}>
        <PlatformSelect
          quiet
          value={draft.platform}
          onChange={(v) => change("platform", v, true)}
        />
      </PropRow>
      <PropRow id="card-record-date" label={t("recordDate")}>
        <DateField
          quiet
          label={t("recordDate")}
          value={draft.record_date}
          onChange={(v) => change("record_date", v, true)}
        />
      </PropRow>
      <PropRow id="card-date" label={t("date")}>
        <DateField
          quiet
          label={t("date")}
          value={draft.scheduled_date}
          onChange={(v) => change("scheduled_date", v, true)}
        />
      </PropRow>
      {recordAfterPublish ? (
        <p role="note" className="pl-[7.5rem] text-xs text-amber-700 dark:text-amber-400">
          {t("recordAfterPublish")}
        </p>
      ) : null}
    </div>
  );

  const texts = TEXT_FIELDS.map(({ key, ph, rows, pageRows, max }) => (
    <Field
      key={key}
      id={`card-${key}`}
      label={t(key)}
      extra={
        key === "caption" ? (
          <span
            className={cn(
              "text-xs tabular-nums text-muted-foreground",
              over && "font-medium text-destructive",
            )}
          >
            {t("counter", { count: draft.caption.length, max: CAPTION_HINT[draft.platform] })}
          </span>
        ) : null
      }
    >
      {key === "script" ? (
        <ScriptEditor
          id="card-script"
          label={t("script")}
          value={draft.script}
          max={max}
          placeholder={t(ph)}
          page={page}
          onChange={(md) => change("script", md, false)}
          onBlur={() => void flush()}
        />
      ) : (
        <Textarea
          id={`card-${key}`}
          rows={page ? pageRows : rows}
          maxLength={max}
          placeholder={t(ph)}
          className={cn(
            "min-h-16 whitespace-pre-wrap [field-sizing:content]",
            page &&
              "max-w-[68ch] border-transparent px-3 text-base leading-7 hover:border-input dark:bg-transparent",
          )}
          value={draft[key]}
          onChange={(e) => change(key, e.target.value, false)}
          onBlur={() => void flush()}
          aria-describedby={key === "caption" && over ? "card-caption-warn" : undefined}
        />
      )}
      {key === "caption" && over ? (
        <p id="card-caption-warn" className="text-xs text-destructive">
          {t("overLimit", { network: tp(draft.platform) })}
        </p>
      ) : null}
    </Field>
  ));

  const deleteDialog = (
    <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {imageCount > 0 ? t("deleteTextImages", { count: imageCount }) : t("deleteText")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={async () => {
              pending.current = {};
              const ok = await remove(card.id);
              if (ok) {
                removeForCard(card.id);
                toast(t("deleted"));
                onClosed();
              } else toast.error(t("deleteError"));
            }}
          >
            {t("delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (page) {
    return (
      <div
        className="relative flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-8"
        {...imageDrop.bind}
      >
        {imageDrop.dragging ? <DropOverlay /> : null}
        <div className="grid gap-4 lg:col-start-1 lg:row-start-1">
          {externalAlert}
          {title}
          <p className="px-0.5 text-xs text-muted-foreground">
            {card.source === "mcp" ? (
              <Sparkles aria-hidden="true" className="mr-1 inline size-3.5 text-primary" />
            ) : null}
            {card.source === "mcp" ? t("byClaude") : t("byYou")} ·{" "}
            {tcp("createdAt", {
              date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
                new Date(card.created_at),
              ),
            })}
          </p>
        </div>
        <aside
          aria-label={t("properties")}
          className="grid content-start gap-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
        >
          {properties}
          <CardImages cardId={card.id} columns={2} />
        </aside>
        <div className="grid gap-6 lg:col-start-1 lg:row-start-2">{texts}</div>
        {deleteDialog}
      </div>
    );
  }

  return (
    <div
      className="relative flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6"
      {...imageDrop.bind}
    >
      {imageDrop.dragging ? <DropOverlay /> : null}
      {externalAlert}
      {title}
      {properties}
      <CardImages cardId={card.id} />
      {texts}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          {card.source === "mcp" ? (
            <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
          ) : null}
          {card.source === "mcp" ? t("byClaude") : t("byYou")} ·{" "}
          {formatRelative(card.created_at, locale)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 aria-hidden="true" data-icon="inline-start" />
          {t("delete")}
        </Button>
      </div>
      {deleteDialog}
    </div>
  );
}

/** Texto de estado do salvamento ("Salvando…", "Salvo", erro), para o cabeçalho de quem usa o editor. */
export function SaveStatus({ state, className }: { state: SaveState; className?: string }) {
  const t = useTranslations("studio.card");
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "text-xs text-muted-foreground",
        state === "error" && "font-medium text-destructive",
        className,
      )}
    >
      {state === "saving" ? t("saving") : null}
      {state === "saved" ? t("saved") : null}
      {state === "error" ? t("saveError") : null}
    </span>
  );
}
