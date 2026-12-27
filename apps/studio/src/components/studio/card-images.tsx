"use client";

import {
  AlertIcon,
  DownloadIcon,
  ImageOffIcon,
  MoreIcon,
  PlusIcon,
  RetryIcon,
  TrashIcon,
  CloseIcon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { useImageUploads, useImagesData } from "@/components/studio/images-provider";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  IMAGE_ACCEPT,
  IMAGE_MAX_PER_CARD,
  IMAGE_QUOTA_LABEL,
  type CardImage,
} from "@/lib/cards/card-images";
import { cn } from "@/lib/utils";

function isFileDrag(e: DragEvent) {
  return Array.from(e.dataTransfer.types).includes("Files");
}

/**
 * Arrastar e colar no cartão aberto inteiro. `bind` vai na raiz do formulário; `overlay` aparece só
 * enquanto arrastam arquivos por cima (texto arrastado e colado seguem como sempre).
 */
export function useCardImageDrop(cardId: string) {
  const { addFiles } = useImageUploads();
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);

  const bind = {
    onDragEnter(e: DragEvent) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    onDragOver(e: DragEvent) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    },
    onDragLeave(e: DragEvent) {
      if (!isFileDrag(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragging(false);
    },
    onDrop(e: DragEvent) {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      addFiles(cardId, Array.from(e.dataTransfer.files));
    },
    onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
      if (files.length === 0) return;
      e.preventDefault();
      addFiles(cardId, files);
    },
  };
  return { dragging, bind };
}

export function DropOverlay() {
  const t = useTranslations("studio.images");
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-lg bg-background/90 text-sm font-medium ring-2 ring-primary/50"
    >
      {t("dropOverlay")}
    </div>
  );
}

/** Bloco do cartão novo: ainda não há onde guardar, então avisa em vez de esconder. */
export function CardImagesDisabled() {
  const t = useTranslations("studio.images");
  return (
    <section className="grid gap-1.5" aria-labelledby="new-images-title">
      <h3 id="new-images-title" className="text-[15px] font-semibold">
        {t("title")}
      </h3>
      <p className="rounded-xl bg-secondary px-4 py-5 text-sm text-muted-foreground">
        {t("saveFirst")}
      </p>
    </section>
  );
}

function Thumb({ image }: { image: CardImage }) {
  const t = useTranslations("studio.images");
  const tc = useTranslations("studio.card");
  const { urls, requestUrl, refreshUrl, downloadUrl, remove } = useImagesData();
  const [broken, setBroken] = useState(false);
  const retried = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const url = urls[image.id];

  useEffect(() => {
    requestUrl(image.id);
  }, [image.id, requestUrl]);

  async function onError() {
    // URL vencida: assina de novo uma vez, em silêncio; se falhar de novo, mostra "Não carregou".
    if (retried.current) {
      setBroken(true);
      return;
    }
    retried.current = true;
    const fresh = await refreshUrl(image.id);
    if (!fresh) setBroken(true);
  }

  async function download() {
    const href = await downloadUrl(image.id);
    if (!href) return;
    const a = document.createElement("a");
    a.href = href;
    a.rel = "noopener noreferrer";
    a.click();
  }

  const failed = broken || url === "";

  return (
    <li className="group relative aspect-square overflow-hidden rounded-md bg-secondary">
      {failed ? (
        <div className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-xs text-muted-foreground">
          <ImageOffIcon aria-hidden="true" className="size-4" />
          {t("errLoad")}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              retried.current = false;
              setBroken(false);
              void refreshUrl(image.id);
            }}
          >
            {t("reload")}
          </Button>
        </div>
      ) : url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${t("title")} ${image.position + 1}`}
          className="block size-full focus-visible:outline-2 focus-visible:outline-ring"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada do Storage; sem next/image */}
          <img
            src={url}
            alt=""
            loading="lazy"
            draggable={false}
            className="size-full object-cover"
            onError={() => void onError()}
          />
        </a>
      ) : (
        <div className="size-full animate-pulse bg-secondary" />
      )}
      {image.is_cover ? (
        <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-medium shadow-sm">
          {t("cover")}
        </span>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon-xs"
            aria-label={t("imageActions")}
            className="absolute top-1 right-1 opacity-0 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100 data-[state=open]:opacity-100"
          >
            <MoreIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onSelect={() => void download()}>
            <DownloadIcon aria-hidden="true" />
            {t("download")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <TrashIcon aria-hidden="true" />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void remove(image.id)}>
              {t("deleteConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function PendingTile({ id }: { id: string }) {
  const t = useTranslations("studio.images");
  const { items, retry, discard } = useImageUploads();
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  const failed = item.phase === "failed";
  return (
    <li className="relative aspect-square overflow-hidden rounded-md bg-secondary">
      {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) */}
      <img
        src={item.previewUrl}
        alt=""
        draggable={false}
        className={cn("size-full object-cover", failed ? "opacity-40 grayscale" : "opacity-60")}
      />
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-1 text-center text-xs ring-1 ring-destructive/40 ring-inset">
          <AlertIcon aria-hidden="true" className="size-4 text-destructive" />
          {t("failed")}
          <div className="flex flex-wrap justify-center gap-1">
            <Button variant="secondary" size="xs" onClick={() => retry(id)}>
              <RetryIcon aria-hidden="true" data-icon="inline-start" />
              {t("retry")}
            </Button>
            <Button variant="ghost" size="xs" onClick={() => discard(id)}>
              {t("remove")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-primary" />
      )}
    </li>
  );
}

/** Bloco "Imagens" do cartão aberto: contador, grade, envio por botão (arrastar e colar vêm do cartão todo). */
export function CardImages({ cardId }: { cardId: string }) {
  const t = useTranslations("studio.images");
  const tc = useTranslations("studio.card");
  const { imagesOf, loaded } = useImagesData();
  const { items, issues, finished, addFiles, dismissIssues } = useImageUploads();
  const input = useRef<HTMLInputElement>(null);

  const images = imagesOf(cardId);
  const mine = items.filter((i) => i.cardId === cardId);
  const count = images.length + mine.filter((i) => i.phase !== "failed").length;
  const full = count >= IMAGE_MAX_PER_CARD;
  const problems = issues[cardId] ?? [];
  const done = finished[cardId];
  const empty = images.length === 0 && mine.length === 0;

  function choose() {
    input.current?.click();
  }

  return (
    <section className="grid gap-2" aria-labelledby={`images-title-${cardId}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 id={`images-title-${cardId}`} className="text-[15px] font-semibold">
          {t("title")}
        </h3>
        <span
          className={cn(
            "text-xs tabular-nums text-muted-foreground",
            full && "font-medium text-foreground",
          )}
        >
          {tc("counter", { count, max: IMAGE_MAX_PER_CARD })}
        </span>
      </div>

      <input
        ref={input}
        type="file"
        multiple
        accept={IMAGE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          addFiles(cardId, Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      {empty ? (
        loaded ? (
          <button
            type="button"
            onClick={choose}
            className="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-xl bg-secondary px-4 py-5 text-center text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
          >
            <span className="pointer-coarse:hidden">
              {t.rich("dropHint", {
                choose: (chunks) => <span className="underline underline-offset-2">{chunks}</span>,
              })}
            </span>
            <span className="hidden pointer-coarse:inline">{t("dropHintTouch")}</span>
            <span className="text-xs">{t("formatsHint")}</span>
          </button>
        ) : (
          <div className="h-24 animate-pulse rounded-xl bg-secondary" />
        )
      ) : (
        <ul role="list" className="grid grid-cols-3 gap-2">
          {images.map((image) => (
            <Thumb key={image.id} image={image} />
          ))}
          {mine.map((item) => (
            <PendingTile key={item.id} id={item.id} />
          ))}
          {full ? null : (
            <li>
              <button
                type="button"
                onClick={choose}
                aria-label={t("add")}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-secondary text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <PlusIcon aria-hidden="true" className="size-5" />
                {t("addShort")}
              </button>
            </li>
          )}
        </ul>
      )}

      {problems.length > 0 ? (
        <div
          role="alert"
          className="mt-1 flex items-start gap-2 rounded-md bg-destructive/5 px-3 py-2 text-xs"
        >
          <AlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
          <ul role="list" className="min-w-0 flex-1 space-y-1">
            {problems.map((p) => (
              <li key={p.id}>
                {t(p.key, {
                  name: p.name ?? "",
                  count: p.count ?? 0,
                  max: p.key === "errQuota" ? IMAGE_QUOTA_LABEL : IMAGE_MAX_PER_CARD,
                })}
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            size="icon-xs"
            className="max-md:size-11"
            aria-label={t("dismiss")}
            onClick={() => dismissIssues(cardId)}
          >
            <CloseIcon aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {done ? t("uploaded", { count: done.count }) : null}
      </p>
    </section>
  );
}
