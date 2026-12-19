"use client";

import { Maximize2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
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
import { useCardUrl } from "@/components/studio/card-url";
import { useImageUploads } from "@/components/studio/images-provider";
import { useCards } from "@/components/studio/cards-provider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { isDateString } from "@/lib/cards/calendar";
import { isPlatform, isStatus, LIMITS, type CardStatus, type Platform } from "@/lib/cards/model";

function readLastPlatform(): Platform {
  try {
    const v = window.localStorage.getItem(LAST_PLATFORM_KEY);
    return isPlatform(v) ? v : "tiktok";
  } catch {
    return "tiktok";
  }
}

/** Cartão novo: título obrigatório; rede, etapa e data com padrões vindos de onde a pessoa clicou. */
function CreateForm({
  initialStatus,
  initialDate,
  onCreated,
}: {
  initialStatus: CardStatus;
  initialDate: string | null;
  onCreated: (id: string) => void;
}) {
  const t = useTranslations("studio.card");
  const { create } = useCards();
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<Platform>("tiktok");
  const [status, setStatus] = useState<CardStatus>(initialStatus);
  const [date, setDate] = useState<string | null>(initialDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona)
  useEffect(() => setPlatform(readLastPlatform()), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim() === "") {
      setError(t("titleRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const row = await create({ title: title.trim(), platform, status, scheduled_date: date });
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
    <form onSubmit={submit} className="flex flex-1 flex-col gap-5 px-6 pb-6" noValidate>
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
        <DateField label={t("date")} value={date} onChange={setDate} />
      </Field>
      <CardImagesDisabled />
      <Button type="submit" size="xl" disabled={busy} className="mt-auto">
        {busy ? t("creating") : t("create")}
      </Button>
    </form>
  );
}

/** Painel do cartão, controlado pela URL (`?card=<id>` ou `?card=new`). Na página própria do cartão não abre. */
export function CardSheet() {
  const t = useTranslations("studio.card");
  const ti = useTranslations("studio.images");
  const { current, close, open } = useCardUrl();
  const { cards, state } = useCards();
  const { activeCount, cancelCard } = useImageUploads();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const editor = useRef<CardEditorHandle>(null);
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const onCardPage = pathname.startsWith("/cards/");

  const isNew = current === "new";
  const card = useMemo(
    () => (current && !isNew && !onCardPage ? cards.find((c) => c.id === current) : undefined),
    [cards, current, isNew, onCardPage],
  );
  const missing = Boolean(current) && !isNew && !onCardPage && state === "ready" && !card;
  useEffect(() => {
    if (missing) {
      toast(t("notFound"));
      close();
    }
  }, [missing, close, t]);

  const rawStatus = search.get("status");
  const rawDate = search.get("date");
  const pageHref = card ? `/cards/${card.id}?from=${pathname.slice(1)}` : "";
  const openNow = !onCardPage && Boolean(current) && (isNew || Boolean(card));

  return (
    <Sheet
      open={openNow}
      onOpenChange={(o) => {
        if (o) return;
        // Fechar com envio em andamento perderia as imagens: pergunta antes.
        if (card && activeCount(card.id) > 0) setConfirmLeave(true);
        else close();
      }}
    >
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[520px]">
        {isNew ? (
          <SheetHeader className="px-6">
            <SheetTitle>{t("new")}</SheetTitle>
            <SheetDescription>{t("newDescription")}</SheetDescription>
          </SheetHeader>
        ) : (
          <div className="flex h-14 shrink-0 items-center gap-2 border-b pr-14 pl-4">
            <SheetTitle className="sr-only">{t("sheetTitle")}</SheetTitle>
            <SheetDescription className="sr-only">{t("sheetDescription")}</SheetDescription>
            {card ? (
              <Button asChild variant="ghost" size="sm" title={t("openPageHint")}>
                <Link
                  href={pageHref}
                  aria-label={t("openPage")}
                  onClick={async (e) => {
                    // Envia o que ainda está pendente antes de trocar de tela.
                    e.preventDefault();
                    await editor.current?.flush();
                    router.push(pageHref);
                  }}
                >
                  <Maximize2 aria-hidden="true" data-icon="inline-start" />
                  <span className="max-sm:sr-only">{t("openPage")}</span>
                </Link>
              </Button>
            ) : null}
            <SaveStatus state={saveState} className="ml-auto" />
          </div>
        )}
        {isNew ? (
          <CreateForm
            key="new"
            initialStatus={isStatus(rawStatus) ? rawStatus : "idea"}
            initialDate={isDateString(rawDate) ? rawDate : null}
            onCreated={(id) => open(id)}
          />
        ) : card ? (
          <CardEditor
            key={card.id}
            ref={editor}
            card={card}
            layout="panel"
            onClosed={close}
            onSaveState={setSaveState}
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
    </Sheet>
  );
}
