"use client";

import { ArrowLeftIcon, CopyIcon, LinkIcon, MoreIcon, TrashIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { CardEditor, SaveStatus, type SaveState } from "@/components/studio/card-editor";
import { SaveTemplateItem } from "@/components/studio/card-template";
import { useCards } from "@/components/studio/cards-provider";
import { FRAME_BAR, FRAME_MAIN, FRAME_SCROLL } from "@/components/studio/frame";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** De onde a pessoa veio (o painel põe `?from=` no link). Só estes três são aceitos. */
const PLACES = ["board", "calendar", "today"] as const;
type Place = (typeof PLACES)[number];

function isPlace(value: string | null): value is Place {
  return PLACES.some((p) => p === value);
}

/** O fio sob a barra só aparece depois de rolar 8 px. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return scrolled;
}

function TopBar({
  backHref,
  place,
  saveState,
  onDelete,
  onAdapt,
  card,
  onSaveTemplate,
  menuRef,
}: {
  menuRef: RefObject<HTMLButtonElement | null>;
  backHref: string;
  card: { hook: string; script: string };
  onSaveTemplate: () => void;
  place: Place | null;
  saveState: SaveState;
  onDelete: () => void;
  onAdapt: () => void;
}) {
  const t = useTranslations("studio");
  const scrolled = useScrolled();
  const content = (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={backHref}>
          <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
          {place ? t("cardPage.backTo", { place: t(`nav.${place}`) }) : t("cardPage.back")}
        </Link>
      </Button>
      <SaveStatus state={saveState} className="ml-auto" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={menuRef} variant="ghost" size="icon" aria-label={t("cardPage.actions")}>
            <MoreIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onSelect={() => {
              void navigator.clipboard
                ?.writeText(window.location.href)
                .then(() => toast(t("cardPage.linkCopied")));
            }}
          >
            <LinkIcon aria-hidden="true" />
            {t("cardPage.copyLink")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onAdapt}>
            <CopyIcon aria-hidden="true" />
            {t("adapt.menu")}
          </DropdownMenuItem>
          <SaveTemplateItem card={card} onSelect={onSaveTemplate} />
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <TrashIcon aria-hidden="true" />
            {t("card.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
  const bar = cn(
    "sticky top-14 z-30 flex h-14 items-center gap-2 px-4 md:top-0 lg:px-8",
    "desktop:sm:top-0",
    FRAME_BAR,
  );
  return <div className={cn(bar, "bg-background", scrolled && "border-b")}>{content}</div>;
}

/** Página própria do cartão: o mesmo editor do painel, com mais espaço. */
export function CardPageView({ id }: { id: string }) {
  const t = useTranslations("studio");
  const app = useTranslations("app.notFound");
  const router = useRouter();
  const search = useSearchParams();
  const { cards, state, refresh, deletedHere } = useCards();
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);

  const from = search.get("from");
  const place = isPlace(from) ? from : null;
  const backHref = `/${place ?? "board"}`;
  const card = useMemo(() => cards.find((c) => c.id === id), [cards, id]);
  // Apagado aqui mesmo (inclusive se o "voltar" do navegador trouxer a página de novo): sai, sem aviso.
  const gone = !card && deletedHere.has(id);
  useEffect(() => {
    if (gone) router.replace(backHref);
  }, [gone, backHref, router]);

  if (state === "error" && !card) {
    return (
      <main className="mx-auto w-full max-w-[720px] px-5 py-10 md:px-7">
        <Alert variant="destructive" className="max-w-xl">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {t("cardPage.loadError")}
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              {t("board.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }

  if (state === "loading") {
    return (
      <main className={cn("flex-1", FRAME_MAIN)} aria-busy="true">
        <div
          aria-hidden="true"
          className="hidden desktop:sm:block desktop:sm:h-(--strip) desktop:sm:border-b"
        />
        <div className="mx-auto w-full max-w-[720px] space-y-6 px-5 py-10 md:px-7">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      </main>
    );
  }

  // Fica em branco até sair, em vez de piscar "não existe mais".
  if (gone) return <main className="flex-1" aria-busy="true" />;

  if (!card) {
    return (
      <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
        <EmptyState
          title={app("title")}
          description={t("card.notFound")}
          action={
            <Button asChild size="xl">
              <Link href="/board">{app("back")}</Link>
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <main className={cn("flex-1 pb-24 md:pb-12", FRAME_MAIN)}>
      <TopBar
        backHref={backHref}
        place={place}
        saveState={saveState}
        onDelete={() => setConfirmDelete(true)}
        onAdapt={() => setAdapting(true)}
        card={card}
        onSaveTemplate={() => setSavingTemplate(true)}
        menuRef={menu}
      />
      <div className={FRAME_SCROLL}>
        <div className="mx-auto w-full max-w-[720px] px-5 py-6 md:px-7 md:py-10">
          <CardEditor
            key={card.id}
            card={card}
            layout="page"
            onSaveState={setSaveState}
            deleteOpen={confirmDelete}
            onDeleteOpenChange={setConfirmDelete}
            adaptOpen={adapting}
            onAdaptOpenChange={setAdapting}
            saveTemplateOpen={savingTemplate}
            onSaveTemplateOpenChange={setSavingTemplate}
            menuRef={menu}
            onClosed={() => router.replace(backHref)}
          />
        </div>
      </div>
    </main>
  );
}
