"use client";

import { SparklesIcon, CloseIcon, InfoIcon } from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { toast } from "sonner";
import { CardImages, DropOverlay, useCardImageDrop } from "@/components/studio/card-images";
import { dayChange } from "@/components/studio/day-time";
import { keepFocus, TimeField } from "@/components/studio/time-field";
import { OFFSETS, useOpenReminders } from "@/components/studio/reminders-dialog";
import { usePublishedToast } from "@/components/studio/published-toast";
import { AdaptDialog } from "@/components/studio/adapt-dialog";
import { CardResult, type ResultKey } from "@/components/studio/card-result";
import { SaveTemplateDialog, UseTemplate } from "@/components/studio/card-template";
import type { TemplateDraft } from "@/components/studio/series/templates";
import { useCardUrl } from "@/components/studio/card-url";
import { VersionsRow } from "@/components/studio/versions-row";
import { useCards } from "@/components/studio/cards-provider";
import { useImagesData } from "@/components/studio/images-provider";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { focusScript, RecordButton, useRecorder } from "@/components/studio/recorder/record-button";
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
import { useReminderSettings } from "@/hooks/use-reminders";
import { ScriptEditor } from "@/components/studio/script-editor";
import { Textarea } from "@/components/ui/textarea";
import { isDateString, todayLocal } from "@/lib/cards/calendar";
import { canHoldLeave } from "@/lib/desktop/leave";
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
  versionsOf,
} from "@/lib/cards/model";
import { templatePatch, templateUndo, undoNotice } from "@/lib/cards/template-apply";
import { formatFieldDate } from "@/lib/ui/format";
import { fitTextarea } from "@/lib/ui/fit-textarea";
import { STAGE_STYLE } from "@/lib/ui/studio-labels";
import { cn } from "@/lib/utils";
import { sessionWatch } from "@/lib/auth/session-gone";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";
import { useCardText } from "@/lib/cards/use-card-text";

export const LAST_PLATFORM_KEY = "otto.lastPlatform";
const SAVE_DELAY_MS = 800;

export type SaveState = "idle" | "saving" | "saved" | "error";
export type CardEditorHandle = { flush: () => Promise<boolean> };

function pick(card: ContentCard): CardFields {
  return {
    title: card.title,
    platform: card.platform,
    status: card.status,
    scheduled_date: card.scheduled_date,
    record_date: card.record_date,
    scheduled_time: card.scheduled_time,
    result_url: card.result_url,
    result_views: card.result_views,
    result_likes: card.result_likes,
    result_comments: card.result_comments,
    result_saves: card.result_saves,
    result_followers: card.result_followers,
    template_ref: card.template_ref,
    hook: card.hook,
    script: card.script,
    caption: card.caption,
    notes: card.notes,
  };
}

function sameFields(a: CardFields, b: CardFields): boolean {
  return (Object.keys(a) as (keyof CardFields)[]).every((k) => a[k] === b[k]);
}

/** Só os campos de `a` que diferem de `b`. */
function changedFields(a: CardFields, b: CardFields): Partial<CardFields> {
  const keys = (Object.keys(a) as (keyof CardFields)[]).filter((k) => a[k] !== b[k]);
  return Object.fromEntries(keys.map((k) => [k, a[k]])) as Partial<CardFields>;
}

/** Valor de uma propriedade: parece texto até o mouse passar ou o foco chegar (estilo Notion). */
const VALUE_BOX =
  "h-9.5 w-full rounded-md border-transparent bg-transparent px-2 text-sm shadow-none hover:bg-secondary focus-visible:bg-secondary max-md:h-11 dark:bg-transparent dark:hover:bg-secondary";
/** Nas listas, a seta só aparece com o mouse ou o foco. */
const SELECT_VALUE_BOX = cn(
  VALUE_BOX,
  "data-[size=default]:h-9.5 max-md:data-[size=default]:h-11 [&>svg]:opacity-0 hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100",
);
const FORM_SELECT = "data-[size=default]:h-11";
/** Texto do cartão: escrito direto na superfície; o fundo só aparece com o mouse ou o foco. */
const SURFACE =
  "-mx-2 min-h-0 w-[calc(100%+1rem)] resize-none rounded-md border-0 bg-transparent px-2 py-1 shadow-none transition-colors [field-sizing:content] hover:bg-secondary/60 focus-visible:bg-secondary/60 focus-visible:ring-0 dark:bg-transparent dark:hover:bg-secondary/60 dark:focus-visible:bg-secondary/60";

export function PlatformSelect({
  value,
  onChange,
  quiet = false,
  id,
}: {
  id?: string;
  value: Platform;
  onChange: (v: Platform) => void;
  quiet?: boolean;
}) {
  const t = useTranslations("studio");
  return (
    <Select value={value} onValueChange={(v) => isPlatform(v) && onChange(v)}>
      <SelectTrigger
        id={id}
        className={cn("w-full", quiet ? SELECT_VALUE_BOX : FORM_SELECT)}
        aria-label={t("card.network")}
      >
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
      <SelectTrigger
        className={cn("w-full", quiet ? SELECT_VALUE_BOX : FORM_SELECT)}
        aria-label={t("card.status")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            <span aria-hidden="true" className={cn("size-2 rounded-full", STAGE_STYLE[s].dot)} />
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
  inline = false,
  holdEmpty = false,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  label: string;
  quiet?: boolean;
  /** Só a largura do texto, para a hora vir na mesma linha (e o dia da semana curto no celular). */
  inline?: boolean;
  /** Há algo a perder com o dia (a hora): campo apagado só vale ao sair dele, não no meio da digitação. */
  holdEmpty?: boolean;
}) {
  const t = useTranslations("studio.card");
  const tCal = useTranslations("studio.cal");
  const locale = useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const input = (
    <Input
      type="date"
      aria-label={label}
      // Parado, o campo mostra a data escrita ("Hoje, 22 dez"); com o foco, o campo nativo.
      className={cn(
        // No toque, o campo nativo tem 16 px: menor que isso o iPhone dá zoom ao focar.
        quiet && cn(VALUE_BOX, "pointer-coarse:text-base"),
        quiet &&
          "peer not-focus:text-transparent not-focus:[&::-webkit-calendar-picker-indicator]:opacity-0",
        // A largura vem do texto por cima; com o foco, do campo nativo.
        inline && "w-0 min-w-full [grid-area:1/1] focus:min-w-38",
      )}
      value={typed ?? value ?? ""}
      onClick={(e) => {
        if (!quiet) return;
        try {
          e.currentTarget.showPicker();
        } catch {
          /* navegador sem seletor: a pessoa digita a data */
        }
      }}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "" && holdEmpty) {
          setTyped("");
          return;
        }
        setTyped(null);
        if (v === "") onChange(null);
        else if (isDateString(v)) onChange(v);
      }}
      onBlur={(e) => {
        if (typed === null) return;
        if (!e.target.validity.badInput) onChange(null);
        setTyped(null);
      }}
    />
  );
  if (!quiet)
    return (
      <div className="flex items-center gap-2">
        {input}
        {value ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onMouseDown={keepFocus}
            onClick={() => onChange(null)}
          >
            {t("clearDate")}
          </Button>
        ) : null}
      </div>
    );
  const text = (short: boolean) =>
    value ? formatFieldDate(value, todayLocal(), locale, { short }) : tCal("noDate");
  return (
    <div className={cn("group/date flex items-center gap-1", inline && "relative")}>
      <div className={cn("relative", inline ? "grid" : "min-w-0 flex-1")}>
        {input}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none flex items-center text-sm",
            inline
              ? "px-2 whitespace-nowrap [grid-area:1/1] peer-focus:invisible"
              : "absolute inset-y-0 left-2 truncate peer-focus:hidden",
            !value && "text-muted-foreground",
          )}
        >
          {inline ? (
            <>
              <span className="sm:hidden">{text(true)}</span>
              <span className="max-sm:hidden">{text(false)}</span>
            </>
          ) : (
            text(false)
          )}
        </span>
      </div>
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn(
            "shrink-0 opacity-0 group-focus-within/date:opacity-100 group-hover/date:opacity-100 pointer-coarse:opacity-100",
            // Com a hora ao lado, o X passa por cima do "às" em vez de abrir um buraco na frase.
            inline &&
              holdEmpty &&
              "absolute left-full z-10 dark:hover:bg-muted pointer-fine:bg-background pointer-fine:[[data-slot=sheet-content]_&]:bg-popover pointer-fine:pointer-events-none pointer-fine:group-focus-within/date:pointer-events-auto pointer-fine:group-hover/date:pointer-events-auto pointer-coarse:static",
          )}
          aria-label={t("clearDate")}
          title={t("clearDate")}
          onMouseDown={keepFocus}
          onClick={() => {
            setTyped(null);
            onChange(null);
          }}
        >
          <CloseIcon aria-hidden="true" />
        </Button>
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

/** Bloco de texto do cartão: título pequeno e o conteúdo direto na superfície. */
function Block({
  id,
  label,
  extra,
  children,
}: {
  id: string;
  label: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id} className="text-[15px] font-semibold">
          {label}
        </Label>
        {extra}
      </div>
      {children}
    </div>
  );
}

/**
 * Linha de propriedade: nome à esquerda, valor à direita. No celular, um valor de duas linhas não puxa o nome para o
 * meio delas.
 */
function PropRow({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid min-h-9.5 grid-cols-[8rem_minmax(0,1fr)] items-center max-md:items-start">
      <Label htmlFor={id} className="text-sm font-normal text-muted-foreground max-md:h-11">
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
  max: number;
}[] = [
  { key: "hook", ph: "hookPh", max: LIMITS.hook },
  { key: "script", ph: "scriptPh", max: LIMITS.script },
  { key: "caption", ph: "captionPh", max: LIMITS.caption },
  { key: "notes", ph: "notesPh", max: LIMITS.notes },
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
  adaptOpen,
  onAdaptOpenChange,
  saveTemplateOpen = false,
  onSaveTemplateOpenChange,
  menuRef,
  ref,
}: {
  card: ContentCard;
  layout: "panel" | "page";
  /** Depois de excluir: quem abriu decide para onde ir. */
  onClosed: () => void;
  onSaveState?: (state: SaveState) => void;
  deleteOpen?: boolean;
  onDeleteOpenChange?: (open: boolean) => void;
  /** "Adaptar para outra rede", também aberto pelo menu de quem usa o editor. */
  adaptOpen?: boolean;
  onAdaptOpenChange?: (open: boolean) => void;
  /** "Salvar como modelo", aberto pelo menu de quem usa o editor. */
  saveTemplateOpen?: boolean;
  onSaveTemplateOpenChange?: (open: boolean) => void;
  /** O botão do menu de onde "Salvar como modelo" foi aberto: o foco volta para ele. */
  menuRef?: RefObject<HTMLElement | null>;
  ref?: Ref<CardEditorHandle>;
}) {
  const t = useTranslations("studio.card");
  const tStudio = useTranslations("studio");
  const tToday = useTranslations("studio.today");
  const tp = useTranslations("studio.platform");
  const tcp = useTranslations("studio.cardPage");
  const tr = useTranslations("studio.reminders");
  const openReminders = useOpenReminders();
  const reminders = useReminderSettings();
  const reminderLabel = OFFSETS.find((o) => o.value === reminders.offset)?.label ?? "at30";
  const locale = useLocale();
  const { cards, save, flushSaves, saves, reread, takeTheirs, keepMine, remove } = useCards();
  const siblings = useMemo(() => versionsOf(card, cards), [card, cards]);
  const { open: openCard } = useCardUrl();
  const router = useRouter();
  const addVersion = useRef<HTMLButtonElement>(null);
  const [innerAdapt, setInnerAdapt] = useState(false);
  const adapting = adaptOpen ?? innerAdapt;
  const setAdapting = onAdaptOpenChange ?? setInnerAdapt;
  const celebrate = usePublishedToast();
  /** O "Desfazer" do aviso pode ser tocado depois que o editor fechou. */
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const imageDrop = useCardImageDrop(card.id);
  const { imagesOf, removeForCard } = useImagesData();
  const imageCount = imagesOf(card.id).length;
  const { start: startRecorder, recorder } = useRecorder();
  const [draft, setDraft] = useState<CardFields>(() => pick(card));
  /** Campos que mudaram por fora enquanto a pessoa digitava. */
  const [external, setExternal] = useState<Partial<CardFields> | null>(null);
  const [innerDelete, setInnerDelete] = useState(false);
  const confirmDelete = deleteOpen ?? innerDelete;
  const setConfirmDelete = onDeleteOpenChange ?? setInnerDelete;
  /** O que o servidor tem, até onde sabemos (inclui o que já enviamos). */
  const baseline = useRef<CardFields>(pick(card));
  const pending = useRef<Partial<CardFields>>({});
  const timer = useRef<number | null>(null);
  const draftRef = useRef(draft);
  const flushRef = useRef<() => Promise<unknown>>(async () => {});
  const onSaveStateRef = useRef(onSaveState);
  useEffect(() => {
    draftRef.current = draft;
    onSaveStateRef.current = onSaveState;
  }, [draft, onSaveState]);

  // Digitado há menos que a espera da fila: também segura a pessoa na tela se a sessão acabar.
  const cardText = useCardText();
  useUnsavedWork({
    pending: () => Object.keys(pending.current).length > 0,
    text: () => cardText(draftRef.current.title, pending.current),
  });

  /** Manda o que foi digitado para a fila de gravação. `true` quando não sobra nada por salvar. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const patch = pending.current;
    pending.current = {};
    if (typeof patch.title === "string" && patch.title.trim() === "") {
      // título vazio não é válido: volta ao último salvo
      delete patch.title;
      setDraft((d) => ({ ...d, title: baseline.current.title }));
    }
    if (Object.keys(patch).length === 0) return flushSaves(card.id);
    const before = baseline.current.status;
    baseline.current = { ...baseline.current, ...patch };
    const publishing = patch.status === "published" && before !== "published";
    // O aviso de "publicado" espera gravar de verdade, mesmo que só na segunda tentativa.
    return save(card.id, patch, (row) => {
      if (!publishing || row.status !== "published") return;
      celebrate(draftRef.current.title, () => {
        // Com o editor aberto, o campo acompanha sem o aviso de mudança de fora.
        if (mounted.current) {
          setDraft((d) => ({ ...d, status: before }));
          baseline.current = { ...baseline.current, status: before };
        }
        void save(card.id, { status: before });
      });
    });
  }, [card.id, save, flushSaves, celebrate]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useImperativeHandle(ref, () => ({ flush }), [flush]);

  // Ao fechar ou trocar de cartão, envia o que ficou pendente.
  useEffect(() => () => void flush(), [flush]);

  // Recarregar ou sair logo depois de digitar: grava já e, onde a pergunta aparece, pede confirmação.
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length === 0) return;
      if (canHoldLeave(navigator.userAgent)) event.preventDefault();
      void flushRef.current();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  const queued = saves.get(card.id);
  const status: SaveState = queued?.status ?? "idle";
  /** "Salvo" de antes de abrir não é notícia; falha e gravação em andamento são. */
  const oldNews = useRef(status === "saved");
  useEffect(() => {
    if (status !== "saved") oldNews.current = false;
    onSaveStateRef.current?.(oldNews.current ? "idle" : status);
  }, [status]);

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

  /** Vários campos numa gravação só (o dia leva a hora junto). */
  function changeMany(patch: Partial<CardFields>) {
    setDraft((d) => ({ ...d, ...patch }));
    pending.current = { ...pending.current, ...patch };
    return flush();
  }

  /**
   * O campo passou a ter algo que não vale: o cartão volta ao que tinha antes de a pessoa mexer. Um pedaço já
   * gravado numa pausa (o "7" de "7x") é desfeito.
   */
  function discard<K extends ResultKey>(key: K, before: CardFields[K]) {
    if (baseline.current[key] !== before) return change(key, before, true);
    delete pending.current[key];
    setDraft((d) => ({ ...d, [key]: before }));
  }

  /**
   * Os campos do modelo numa gravação só. O "Desfazer" pode vir bem depois, com a ficha aberta ou fechada: ele
   * olha o cartão de agora, não o da hora do aviso.
   */
  function applyTemplate(picked: TemplateDraft) {
    const { hook, script, template_ref } = draftRef.current;
    const before = { hook, script, template_ref };
    const applied = templatePatch(picked);
    void changeMany(applied);
    async function undoTemplate() {
      const saved = await reread(card.id);
      if (!saved) return;
      const now = mounted.current ? [draftRef.current, saved] : [saved];
      const undo = templateUndo(before, applied, now);
      const notice = undoNotice(applied, undo);
      if (notice) toast(tStudio(`templates.${notice}`));
      if (Object.keys(undo).length === 0) return;
      if (mounted.current) void changeMany(undo);
      else void save(card.id, undo);
    }
    toast(tStudio("templates.applied"), {
      action: { label: tStudio("templates.undo"), onClick: () => void undoTemplate() },
    });
  }

  function changeDate(date: string | null) {
    const { patch, undo } = dayChange(date, draftRef.current);
    void changeMany(patch).then((ok) => {
      if (!ok || !undo) return;
      toast(t("dayTimeRemoved"), {
        action: {
          label: tToday("undo"),
          onClick: () => {
            if (mounted.current) void changeMany(undo);
            else void save(card.id, undo);
          },
        },
      });
    });
  }

  // Mudança vinda de fora (o Claude): se a pessoa não digitou nada, adota; senão avisa.
  // `card` já vem com o que está na fila por cima, então uma gravação que falha não parece mudança de fora.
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
      const changed = changedFields(server, baseline.current);
      setExternal((prev) => ({ ...prev, ...changed }));
    }
  }, [card]);

  function adoptExternal() {
    const theirs: Partial<CardFields> = { ...external };
    for (const key of Object.keys(theirs) as (keyof CardFields)[]) delete pending.current[key];
    baseline.current = { ...baseline.current, ...theirs };
    setDraft((d) => ({ ...d, ...theirs }));
    setExternal(null);
    // Se o texto da pessoa já tinha ido para o banco, a versão escolhida precisa voltar para lá.
    const write = changedFields({ ...pick(card), ...theirs }, pick(card));
    if (Object.keys(write).length > 0) void save(card.id, write);
  }

  /** Campos parados: mudaram por fora antes de o texto da pessoa salvar. Nada é gravado até ela escolher. */
  const conflicts = Object.keys(queued?.theirs ?? {}) as (keyof CardFields)[];

  function adoptTheirs() {
    const theirs = takeTheirs(card.id);
    for (const key of Object.keys(theirs) as (keyof CardFields)[]) delete pending.current[key];
    baseline.current = { ...baseline.current, ...theirs };
    setDraft((d) => ({ ...d, ...theirs }));
    setExternal(null);
  }

  const fieldNames: Record<keyof CardFields, string> = {
    title: t("titleLabel"),
    status: t("status"),
    platform: t("network"),
    record_date: t("recordDate"),
    scheduled_date: t("date"),
    scheduled_time: t("time"),
    template_ref: tStudio("series.template"),
    result_url: tStudio("result.link"),
    result_views: tStudio("result.views"),
    result_likes: tStudio("result.likes"),
    result_comments: tStudio("result.comments"),
    result_saves: tStudio("result.saves"),
    result_followers: tStudio("result.followers"),
    hook: t("hook"),
    script: t("script"),
    caption: t("caption"),
    notes: t("notes"),
  };

  /** Lê o que está na tela, mesmo ainda não salvo. */
  function openRecorder(from: HTMLElement) {
    void flush();
    void startRecorder(
      {
        cardId: card.id,
        title: draft.title.trim() || t("noTitle"),
        hook: draft.hook,
        script: draft.script,
      },
      from,
      () => focusScript(),
    );
  }

  /** A outra versão abre no mesmo lugar (painel ou página). Se o texto daqui não salvou, fica aqui, com o erro. */
  async function openSibling(id: string) {
    setAdapting(false);
    if (!(await flush()) || sessionWatch.hold()) return;
    if (layout === "panel") openCard(id, undefined, { replace: true });
    else router.push(`/cards/${id}${window.location.search}`);
  }

  const over = draft.caption.length > CAPTION_HINT[draft.platform];
  const recordAfterPublish =
    draft.record_date !== null &&
    draft.scheduled_date !== null &&
    draft.record_date > draft.scheduled_date;

  const conflictAlert =
    conflicts.length > 0 ? (
      <Alert>
        <InfoIcon aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("conflict", {
            fields: new Intl.ListFormat(locale).format(conflicts.map((k) => fieldNames[k])),
          })}
          <Button size="sm" variant="outline" onClick={adoptTheirs}>
            {t("useNew")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => keepMine(card.id)}>
            {t("keepMine")}
          </Button>
        </AlertDescription>
      </Alert>
    ) : null;

  const externalAlert =
    external && !conflictAlert ? (
      <Alert>
        <SparklesIcon aria-hidden="true" />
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
        SURFACE,
        "shrink-0 text-[26px] leading-8 font-semibold tracking-[-0.02em] md:pointer-fine:text-[26px]",
      )}
      ref={(node) => fitTextarea(node)}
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
    <div className="-mt-3 grid">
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
        <div className="flex flex-wrap items-center gap-x-1 max-md:flex-col max-md:items-start">
          <DateField
            quiet
            inline
            holdEmpty={draft.scheduled_time !== null}
            label={t("date")}
            value={draft.scheduled_date}
            onChange={changeDate}
          />
          {draft.scheduled_date ? (
            <TimeField
              value={draft.scheduled_time}
              onChange={(v, immediate) => change("scheduled_time", v, immediate)}
              onBlur={() => void flush()}
            />
          ) : null}
        </div>
      </PropRow>
      {draft.scheduled_time && openReminders && draft.status !== "published" ? (
        <PropRow id="card-reminder" label={tr("row")}>
          <Button
            id="card-reminder"
            type="button"
            variant="ghost"
            className={cn(VALUE_BOX, "justify-start font-normal")}
            onClick={(e) => openReminders(e.currentTarget)}
          >
            {reminders.on ? tr(reminderLabel) : tr("off")}
          </Button>
        </PropRow>
      ) : null}
      <VersionsRow
        siblings={siblings}
        addRef={addVersion}
        onOpen={(id) => void openSibling(id)}
        onAdapt={() => setAdapting(true)}
      />
      {recordAfterPublish ? (
        <p role="note" className="pl-[8.5rem] text-xs text-warning">
          {t("recordAfterPublish")}
        </p>
      ) : null}
    </div>
  );

  const texts = TEXT_FIELDS.map(({ key, ph, max }) => (
    <Block
      key={key}
      id={`card-${key}`}
      label={t(key)}
      extra={
        key === "script" ? (
          <RecordButton
            highlight={draft.status === "recording"}
            onClick={(e) => openRecorder(e.currentTarget)}
          />
        ) : key === "caption" && draft.caption.length > 0 ? (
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
          onChange={(md) => change("script", md, false)}
          onBlur={() => void flush()}
        />
      ) : (
        <Textarea
          id={`card-${key}`}
          rows={1}
          maxLength={max}
          placeholder={t(ph)}
          className={cn(
            SURFACE,
            "text-base leading-6 whitespace-pre-wrap max-md:py-2.5 md:pointer-fine:text-[15px]",
          )}
          ref={(node) => fitTextarea(node)}
          value={draft[key]}
          onChange={(e) => change(key, e.target.value, false)}
          onBlur={() => void flush()}
          aria-describedby={key === "caption" && over ? "card-caption-warn" : undefined}
        />
      )}
      {key === "script" && draft.script.trim() === "" ? (
        <UseTemplate hasHook={draft.hook.trim() !== ""} onApply={applyTemplate} />
      ) : null}
      {key === "caption" && over ? (
        <p id="card-caption-warn" className="text-xs text-destructive">
          {t("overLimit", { network: tp(draft.platform) })}
        </p>
      ) : null}
    </Block>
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
              // O que está na fila só é jogado fora se o cartão for mesmo apagado.
              const ok = await remove(card.id);
              if (ok) {
                pending.current = {};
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

  return (
    <div
      className={cn(
        "relative flex flex-col gap-7",
        layout === "panel" && "min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-6",
      )}
      {...imageDrop.bind}
    >
      {imageDrop.dragging ? <DropOverlay /> : null}
      {conflictAlert}
      {externalAlert}
      {title}
      {properties}
      {/* Depois de publicar, é o que a pessoa veio fazer: vem antes do gancho. */}
      {draft.status === "published" ? (
        <CardResult
          values={draft}
          onChange={(key, value) => change(key, value, false)}
          onDiscard={discard}
          flush={flush}
        />
      ) : null}
      {texts}
      <CardImages cardId={card.id} />
      <p className="text-xs text-muted-foreground">
        {card.source === "mcp" ? (
          <SparklesIcon aria-hidden="true" className="mr-1 inline size-3.5 text-primary" />
        ) : null}
        {card.source === "mcp" ? t("byClaude") : t("byYou")} ·{" "}
        {tcp("createdAt", {
          date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
            new Date(card.created_at),
          ),
        })}
      </p>
      {deleteDialog}
      <AdaptDialog
        open={adapting}
        onOpenChange={setAdapting}
        returnTo={addVersion}
        card={card}
        draft={draft}
        siblings={siblings}
        hasImages={imageCount > 0}
        flush={flush}
        onOpenSibling={(id) => void openSibling(id)}
      />
      <SaveTemplateDialog
        open={saveTemplateOpen}
        onOpenChange={(o) => onSaveTemplateOpenChange?.(o)}
        card={draft}
        returnTo={menuRef}
      />
      {recorder}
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
