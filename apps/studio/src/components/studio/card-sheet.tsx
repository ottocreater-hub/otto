"use client";

import { CloseIcon, CopyIcon, ExpandIcon, LinkIcon, MoreIcon, TrashIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { usePreferredPlatform } from "@/components/onboarding/onboarding-provider";
import { CardImagesDisabled } from "@/components/studio/card-images";
import {
  CardEditor,
  DateField,
  Field,
  LAST_PLATFORM_KEY,
  PlatformSelect,
  SaveStatus,
  StatusSelect,
  type CardEditorHandle,
  type SaveState,
} from "@/components/studio/card-editor";
import { SaveTemplateItem } from "@/components/studio/card-template";
import { focusBackTarget, newCardDraft, useCardUrl } from "@/components/studio/card-url";
import { ScriptEditor } from "@/components/studio/script-editor";
import type { TemplateDraft } from "@/components/studio/series/templates";
import { useImageUploads } from "@/components/studio/images-provider";
import { useCards } from "@/components/studio/cards-provider";
import { TimeField } from "@/components/studio/time-field";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { isDateString } from "@/lib/cards/calendar";
import { isGoneHere, shouldWarnMissing } from "@/lib/cards/deletions";
import { isPlatform, isStatus, LIMITS, type CardStatus, type Platform } from "@/lib/cards/model";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";
import { useCardText } from "@/lib/cards/use-card-text";

/**
 * Painel solto, a 12 px das bordas; no celular, a tela toda. Sem contorno na caixa: ela recebe o
 * foco ao abrir, e o anel em volta da ficha inteira não diz nada. Os controles dentro mantêm o seu.
 */
const PANEL =
  "outline-none gap-0 duration-[250ms] ease-[var(--ease-otto)] data-[side=right]:w-full data-[side=right]:border-l-0 data-[side=right]:sm:inset-y-3 data-[side=right]:sm:right-3 data-[side=right]:sm:h-auto data-[side=right]:sm:w-[520px] data-[side=right]:sm:max-w-[calc(100%-1.5rem)] sm:rounded-[20px] desktop:max-sm:data-[side=right]:top-(--strip) desktop:max-sm:data-[side=right]:h-auto desktop:data-[side=right]:sm:top-[calc(var(--strip)+12px)] desktop:sm:rounded-[16px]";

function readLastPlatform(fallback: Platform): Platform {
  try {
    const v = window.localStorage.getItem(LAST_PLATFORM_KEY);
    return isPlatform(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

/** Cartão novo: título obrigatório; rede, etapa e data com padrões vindos de onde a pessoa clicou. */
function CreateForm({
  initialStatus,
  initialDate,
  initialTitle,
  draft,
  dirtyRef,
  onCreated,
}: {
  initialStatus: CardStatus;
  initialDate: string | null;
  initialTitle: string;
  /** Vindo de um modelo: gancho e roteiro já preenchidos. */
  draft: TemplateDraft | null;
  /** Diz ao painel se há algo a perder ao fechar. */
  dirtyRef: RefObject<boolean>;
  onCreated: (id: string) => void;
}) {
  const t = useTranslations("studio.card");
  const { create } = useCards();
  const [title, setTitle] = useState(initialTitle);
  const preferred = usePreferredPlatform();
  const [platform, setPlatform] = useState<Platform>(preferred);
  const [status, setStatus] = useState<CardStatus>(initialStatus);
  const [date, setDate] = useState<string | null>(initialDate);
  const [time, setTime] = useState<string | null>(null);
  const [hook, setHook] = useState(draft?.hook ?? "");
  const [script, setScript] = useState(draft?.script ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A rede que veio preenchida: trocar por ela de novo não é mudança.
  const [filled, setFilled] = useState<Platform>(preferred);
  useEffect(() => {
    const last = readLastPlatform(preferred);
    /* eslint-disable react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona) */
    setPlatform(last);
    setFilled(last);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [preferred]);
  const dirty =
    title.trim() !== initialTitle.trim() ||
    platform !== filled ||
    status !== initialStatus ||
    date !== initialDate ||
    time !== null ||
    hook !== (draft?.hook ?? "") ||
    script !== (draft?.script ?? "");
  useEffect(() => {
    dirtyRef.current = dirty;
    return () => {
      dirtyRef.current = false;
    };
  }, [dirty, dirtyRef]);

  const cardText = useCardText();
  useUnsavedWork({
    pending: () => dirty,
    text: () => cardText("", { title, hook, script }),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim() === "") {
      setError(t("titleRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const row = await create({
      title: title.trim(),
      platform,
      status,
      scheduled_date: date,
      scheduled_time: date ? time : null,
      ...(draft ? { hook, script, template_ref: draft.template_ref } : {}),
    });
    setBusy(false);
    if (!row) {
      setError(t("createError"));
      return;
    }
    try {
      window.localStorage.setItem(LAST_PLATFORM_KEY, platform);
    } catch {
      /* ok */
    }
    onCreated(row.id);
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-1 scroll-pb-24 flex-col gap-5 overflow-y-auto px-7"
      noValidate
    >
      <Field id="new-title" label={t("titleLabel")}>
        <Input
          id="new-title"
          autoFocus
          maxLength={LIMITS.title}
          placeholder={t("titlePlaceholder")}
          value={title}
          aria-invalid={error !== null && title.trim() === ""}
          onChange={(e) => setTitle(e.target.value)}
        />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="new-network" label={t("network")}>
          <PlatformSelect value={platform} onChange={setPlatform} />
        </Field>
        <Field id="new-status" label={t("status")}>
          <StatusSelect value={status} onChange={setStatus} />
        </Field>
      </div>
      <Field id="new-date" label={t("date")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="min-w-48 flex-1">
            <DateField
              label={t("date")}
              holdEmpty={time !== null}
              value={date}
              onChange={(v) => {
                setDate(v);
                if (v === null) setTime(null);
              }}
            />
          </div>
          {date ? <TimeField value={time} onChange={setTime} /> : null}
        </div>
      </Field>
      {draft ? (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="new-hook" className="text-[15px] font-semibold">
              {t("hook")}
            </Label>
            <Textarea
              id="new-hook"
              rows={2}
              className="resize-none"
              maxLength={LIMITS.hook}
              placeholder={t("hookPh")}
              value={hook}
              onChange={(e) => setHook(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-script" className="text-[15px] font-semibold">
              {t("script")}
            </Label>
            <ScriptEditor
              id="new-script"
              label={t("script")}
              value={script}
              max={LIMITS.script}
              placeholder={t("scriptPh")}
              onChange={setScript}
              onBlur={() => {}}
            />
          </div>
        </>
      ) : null}
      <CardImagesDisabled />
      <div className="sticky bottom-0 z-10 -mx-7 mt-auto grid shrink-0 bg-popover px-7 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-b-[20px] desktop:sm:rounded-b-[16px]">
        <Button type="submit" size="xl" disabled={busy}>
          {busy ? t("creating") : t("create")}
        </Button>
      </div>
    </form>
  );
}

/** Painel do cartão, controlado pela URL (`?card=<id>` ou `?card=new`). Na página própria do cartão não abre. */
export function CardSheet() {
  const t = useTranslations("studio.card");
  const ti = useTranslations("studio.images");
  const { current, close, open } = useCardUrl();
  const { cards, state, deletedHere } = useCards();
  const { activeCount, cancelCard } = useImageUploads();
  const tp = useTranslations("studio.cardPage");
  const ta = useTranslations("studio.adapt");
  const tc = useTranslations("common");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Guarda de qual cartão é o diálogo: se o painel trocar por baixo dele, não reabre em outro.
  const [adaptFor, setAdaptFor] = useState<string | null>(null);
  const [templateFor, setTemplateFor] = useState<string | null>(null);
  const newDirty = useRef(false);
  // Onde a pessoa estava no formulário, para "Continuar escrevendo" voltar para lá.
  const writingAt = useRef<HTMLElement | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const editor = useRef<CardEditorHandle>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Na página de um cartão, o painel não repete o mesmo; outro cartão (o aviso de texto sem salvar) abre por cima.
  const onCardPage =
    pathname.startsWith("/cards/") && (!current || pathname === `/cards/${current}`);

  const isNew = current === "new";
  const card = useMemo(
    () => (current && !isNew && !onCardPage ? cards.find((c) => c.id === current) : undefined),
    [cards, current, isNew, onCardPage],
  );
  const missing =
    !onCardPage && shouldWarnMissing({ current, cards, ready: state === "ready", deletedHere });
  // "Voltar" para o painel de um cartão apagado aqui: limpa o endereço sem avisar nada.
  const gone = !onCardPage && isGoneHere({ current, cards, deletedHere });
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);
  useEffect(() => {
    if (missing) {
      toast(t("notFound"));
      close();
    }
  }, [missing, close, t]);

  const rawStatus = search.get("status");
  const rawDate = search.get("date");
  // Vem da busca: "Criar cartão “…”".
  const newTitle = (search.get("title") ?? "").slice(0, LIMITS.title);
  const draft = isNew ? newCardDraft() : null;
  const pageHref = card ? `/cards/${card.id}?from=${pathname.slice(1)}` : "";
  const openNow = !onCardPage && Boolean(current) && (isNew || Boolean(card));
  // O último cartão mostrado: ao fechar, a URL já não diz qual era.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (card) shown.current = card.id;
    else if (isNew) shown.current = null;
  }, [card, isNew]);

  return (
    <Sheet
      open={openNow}
      onOpenChange={(o) => {
        if (o) return;
        // Nos primeiros milésimos do modo gravação o Esc ainda chega à ficha: ela não fecha.
        if (document.querySelector('[data-recorder][data-state="open"]')) return;
        // Fechar com envio em andamento perderia as imagens: pergunta antes.
        if (card && activeCount(card.id) > 0) setConfirmLeave(true);
        else if (isNew && newDirty.current) {
          const focused = document.activeElement;
          writingAt.current =
            focused instanceof HTMLElement && focused.closest("form") ? focused : null;
          setConfirmDiscard(true);
        } else close();
      }}
    >
      <SheetContent
        showCloseButton={false}
        // O fundo some junto com a ficha: mais curto, ele deixaria a próxima ficha surda ao toque.
        overlayClassName="bg-transparent duration-[250ms] dark:bg-black/30"
        className={PANEL}
        // Tocar no aviso ("Desfazer") não é tocar fora da ficha.
        onInteractOutside={(e) => {
          if ((e.target as Element | null)?.closest?.("[data-sonner-toast]")) e.preventDefault();
        }}
        // Sem isto o foco inicial cairia no botão "mais", já com o contorno: fica no painel.
        onOpenAutoFocus={(e) => {
          if (isNew) return;
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
        }}
        onCloseAutoFocus={(e) => {
          const target = focusBackTarget(shown.current);
          if (!target) return;
          e.preventDefault();
          target.focus();
        }}
      >
        <div className="flex h-16 shrink-0 items-center gap-1 pr-3 pl-7">
          {isNew ? (
            <SheetTitle className="mr-auto text-xl font-semibold tracking-[-0.014em]">
              {t("new")}
            </SheetTitle>
          ) : (
            <>
              <SheetTitle className="sr-only">{t("sheetTitle")}</SheetTitle>
              <SheetDescription className="sr-only">{t("sheetDescription")}</SheetDescription>
              <SaveStatus state={saveState} className="mr-auto" />
            </>
          )}
          {card ? (
            <>
              <Button asChild variant="ghost" size="icon" title={t("openPageHint")}>
                <Link
                  href={pageHref}
                  aria-label={t("openPage")}
                  onClick={async (e) => {
                    // Envia o que está pendente antes de trocar de tela; se não salvar, fica na ficha.
                    e.preventDefault();
                    if ((await editor.current?.flush()) === false) return;
                    router.push(pageHref);
                  }}
                >
                  <ExpandIcon aria-hidden="true" />
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button ref={menu} variant="ghost" size="icon" aria-label={tp("actions")}>
                    <MoreIcon aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    onSelect={() => {
                      void navigator.clipboard
                        ?.writeText(`${window.location.origin}/cards/${card.id}`)
                        .then(() => toast(tp("linkCopied")));
                    }}
                  >
                    <LinkIcon aria-hidden="true" />
                    {tp("copyLink")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setAdaptFor(card.id)}>
                    <CopyIcon aria-hidden="true" />
                    {ta("menu")}
                  </DropdownMenuItem>
                  <SaveTemplateItem card={card} onSelect={() => setTemplateFor(card.id)} />
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                    <TrashIcon aria-hidden="true" />
                    {t("delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
          <SheetClose asChild>
            <Button variant="ghost" size="icon" aria-label={tc("close")}>
              <CloseIcon aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        {isNew ? (
          <SheetDescription className="px-7 pb-5">{t("newDescription")}</SheetDescription>
        ) : null}
        {isNew ? (
          <CreateForm
            key={`new-${newTitle}-${draft?.template_ref ?? ""}`}
            initialTitle={newTitle}
            draft={draft}
            initialStatus={isStatus(rawStatus) ? rawStatus : "idea"}
            initialDate={isDateString(rawDate) ? rawDate : null}
            dirtyRef={newDirty}
            // Substitui "?card=new": voltar não pode reabrir o formulário vazio.
            onCreated={(id) => open(id, undefined, { replace: true })}
          />
        ) : card ? (
          <CardEditor
            key={card.id}
            ref={editor}
            card={card}
            layout="panel"
            onClosed={close}
            onSaveState={setSaveState}
            deleteOpen={confirmDelete}
            onDeleteOpenChange={setConfirmDelete}
            adaptOpen={adaptFor === card.id}
            onAdaptOpenChange={(o) => setAdaptFor(o ? card.id : null)}
            saveTemplateOpen={templateFor === card.id}
            onSaveTemplateOpenChange={(o) => setTemplateFor(o ? card.id : null)}
            menuRef={menu}
          />
        ) : null}
      </SheetContent>
      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ti("leaveTitle")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{ti("leaveCancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (card) cancelCard(card.id);
                close();
              }}
            >
              {ti("leaveConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            // Ao descartar, o formulário já saiu e o painel devolve o foco por conta própria.
            const back = writingAt.current?.isConnected
              ? writingAt.current
              : document.getElementById("new-title");
            back?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("discardTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("discardText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("discardCancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                writingAt.current = null;
                newDirty.current = false;
                close();
              }}
            >
              {t("discardConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
