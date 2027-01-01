"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { toast } from "sonner";
import { InfoIcon } from "@/components/icons";
import {
  captionTooLong,
  createVersions,
  otherPlatforms,
  versionRows,
  type AdaptPick,
  type AdaptPicks,
} from "@/components/studio/adapt";
import { useCards } from "@/components/studio/cards-provider";
import { isTime } from "@/components/studio/day-time";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { isDateString, todayLocal } from "@/lib/cards/calendar";
import { versionRoot, type CardFields, type ContentCard, type Platform } from "@/lib/cards/model";
import { formatCardDate, formatTime } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

type BodyProps = {
  card: ContentCard;
  /** O que está na tela, ainda que não salvo. */
  draft: CardFields;
  siblings: readonly ContentCard[];
  hasImages: boolean;
  /** Salva o que está pendente no original; `false` cancela a criação. */
  flush: () => Promise<boolean>;
  onClose: () => void;
  onOpenSibling: (id: string) => void;
};

/** "Adaptar para outra rede": um cartão próprio por rede marcada. */
export function AdaptDialog({
  open,
  onOpenChange,
  returnTo,
  ...props
}: Omit<BodyProps, "onClose"> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Recebe o foco ao fechar (o "+ Adaptar", mesmo quando quem abriu foi o menu). */
  returnTo: RefObject<HTMLElement | null>;
}) {
  const busy = useRef(false);
  // Cada abertura começa do zero, mesmo que a anterior ainda esteja saindo da tela.
  const [seen, setSeen] = useState({ open, round: 0 });
  if (seen.open !== open) setSeen({ open, round: seen.round + (open ? 1 : 0) });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy.current) onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-y-auto sm:max-w-[520px] sm:p-7 desktop:max-h-[calc(100dvh-var(--strip)-2rem)]"
        onOpenAutoFocus={(e) => {
          // O foco fica no diálogo: a primeira caixa não nasce com contorno.
          e.preventDefault();
          if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          returnTo.current?.focus();
        }}
      >
        <AdaptBody key={seen.round} busyRef={busy} onClose={() => onOpenChange(false)} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function AdaptBody({
  card,
  draft,
  siblings,
  hasImages,
  flush,
  onClose,
  onOpenSibling,
  busyRef,
}: BodyProps & { busyRef: RefObject<boolean> }) {
  const t = useTranslations("studio.adapt");
  const tp = useTranslations("studio.platform");
  const { createMany, readVersions, reload } = useCards();
  const [picks, setPicks] = useState<AdaptPicks>({});
  const [failed, setFailed] = useState(false);
  /** Os irmãos como estavam no clique: os novos não mudam a lista enquanto o diálogo sai. */
  const [frozen, setFrozen] = useState<readonly ContentCard[] | null>(null);
  const busy = frozen !== null;
  const list = frozen ?? siblings;

  const platforms = otherPlatforms(draft.platform);
  const versionOf = (platform: Platform) => list.find((c) => c.platform === platform);
  const allDone = platforms.every((p) => versionOf(p));
  const rows = versionRows(card, draft, picks, list);

  // Redes e dias marcados e ainda não criados.
  useUnsavedWork({
    pending: () => Object.values(picks).some(Boolean),
    text: () =>
      platforms
        .flatMap((platform) => {
          const pick = picks[platform];
          return pick ? [[`${tp(platform)}:`, pick.date, pick.time].filter(Boolean).join(" ")] : [];
        })
        .join("\n"),
  });

  const setPick = (platform: Platform, pick: AdaptPick | undefined) =>
    setPicks((prev) => ({ ...prev, [platform]: pick }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current || rows.length === 0) return;
    // A trava é um ref: dois cliques no mesmo instante não passam.
    busyRef.current = true;
    setFrozen(siblings);
    setFailed(false);
    let created: ContentCard[] | null = null;
    try {
      created = await createVersions({
        flush,
        read: () => readVersions(versionRoot(card)),
        // O grupo inclui o próprio cartão; a rede dele nunca entra na lista a criar.
        missing: (group) => versionRows(card, draft, picks, group),
        createMany,
        sync: reload,
      });
    } finally {
      busyRef.current = false;
      // Nada criado: o diálogo fica, com a lista como está agora.
      if (!created?.length) {
        setFrozen(null);
        setFailed(!created);
      }
    }
    if (!created?.length) return;
    onClose();
    toast(t("done", { count: created.length }));
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogTitle className="text-xl leading-7 font-semibold">{t("title")}</DialogTitle>
      <DialogDescription className="mt-1.5 leading-5">
        {t(allDone ? "allDone" : "text")}
      </DialogDescription>

      <ul className="mt-4">
        {platforms.map((platform) => {
          const existing = versionOf(platform);
          const pick = picks[platform];
          const id = `adapt-${platform}`;
          const name = tp(platform);
          const icon = <PlatformIcon platform={platform} className="size-5" />;
          const label = <span className="text-[15px] font-medium">{name}</span>;
          if (existing)
            return (
              <li key={platform} className="flex min-h-15 items-center gap-3 border-t py-3">
                <span className={cn("flex min-w-0 flex-1 items-center gap-3", !allDone && "pl-8")}>
                  {icon}
                  {/* Em 320 o "Já tem cartão" não cabe ao lado do nome: desce para baixo dele. */}
                  <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
                    {label}
                    {allDone ? null : (
                      <span className="text-[13px] text-muted-foreground">{t("has")}</span>
                    )}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="link"
                  className="h-9 px-1 max-sm:h-11"
                  aria-label={`${t("open")} ${name}`}
                  disabled={busy}
                  onClick={() => onOpenSibling(existing.id)}
                >
                  {t("open")}
                </Button>
              </li>
            );
          return (
            <li key={platform} className="border-t py-3">
              <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
                <label
                  htmlFor={id}
                  className="-my-3 flex min-h-15 min-w-0 flex-1 cursor-pointer items-center gap-3 py-3"
                >
                  <Checkbox
                    id={id}
                    className="size-5"
                    checked={pick !== undefined}
                    disabled={busy}
                    onCheckedChange={(checked) =>
                      setPick(
                        platform,
                        checked === true
                          ? { date: draft.scheduled_date, time: draft.scheduled_time }
                          : undefined,
                      )
                    }
                  />
                  {icon}
                  {label}
                </label>
                {pick ? (
                  <PickFields
                    platform={name}
                    pick={pick}
                    disabled={busy}
                    onChange={(next) => setPick(platform, next)}
                  />
                ) : null}
              </div>
              {pick && captionTooLong(draft.caption, platform) ? (
                <p className="mt-2 pl-8 text-[13px] leading-[18px] text-warning">
                  {t("longCaption", { platform: name })}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {hasImages && !allDone ? (
        <div className="mt-1 flex gap-2.5 rounded-[10px] bg-muted p-3 text-[13px] leading-[19px]">
          <InfoIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
          <p>{t("noImages")}</p>
        </div>
      ) : null}
      {failed && !allDone ? (
        <p role="alert" className="mt-3 text-[13px] leading-[18px] text-destructive">
          {t("error")}
        </p>
      ) : null}

      <DialogFooter className="mt-5">
        {allDone ? (
          <CloseButton onClick={onClose} />
        ) : (
          <>
            <Button
              type="button"
              variant="secondary"
              className="max-sm:h-11"
              disabled={busy}
              onClick={onClose}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" className="max-sm:h-11" disabled={busy || rows.length === 0}>
              {busy ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
              {t("submit", { count: rows.length })}
            </Button>
          </>
        )}
      </DialogFooter>
    </form>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("common");
  return (
    <Button type="button" variant="secondary" className="max-sm:h-11" onClick={onClick}>
      {t("close")}
    </Button>
  );
}

/** Dia e hora de uma rede marcada: na linha no computador, embaixo no celular. Sem dia, não há hora. */
function PickFields({
  platform,
  pick,
  disabled,
  onChange,
}: {
  platform: string;
  pick: AdaptPick;
  disabled: boolean;
  onChange: (pick: AdaptPick) => void;
}) {
  const t = useTranslations("studio.adapt");
  const tCal = useTranslations("studio.cal");
  const locale = useLocale();
  return (
    <div className="flex gap-2 max-sm:w-full max-sm:pl-8">
      <PickInput
        type="date"
        label={t("dateFor", { platform })}
        className="max-sm:min-w-0 max-sm:flex-1 sm:w-34"
        value={pick.date}
        text={pick.date ? formatCardDate(pick.date, locale, todayLocal()) : tCal("noDate")}
        valid={isDateString}
        disabled={disabled}
        onChange={(date) => onChange({ date, time: date ? pick.time : null })}
      />
      {pick.date ? (
        <PickInput
          type="time"
          label={t("timeFor", { platform })}
          className="w-[6.875rem] shrink-0"
          value={pick.time}
          text={pick.time ? formatTime(pick.time, locale) : null}
          valid={isTime}
          disabled={disabled}
          onChange={(time) => onChange({ date: pick.date, time })}
        />
      ) : null}
    </div>
  );
}

/**
 * Campo nativo com o valor escrito por cima quando parado ("29 dez"). Apagar um pedaço não muda nada até sair do
 * campo; apagado por inteiro, o valor sai.
 */
function PickInput({
  type,
  label,
  className,
  value,
  text,
  valid,
  disabled,
  onChange,
}: {
  type: "date" | "time";
  label: string;
  className: string;
  value: string | null;
  /** O que aparece parado; `null` deixa o próprio campo aparecer. */
  text: string | null;
  valid: (value: string) => boolean;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <span className={cn("relative flex", className)}>
      <Input
        type={type}
        aria-label={label}
        disabled={disabled}
        className={cn(
          "h-10 w-full min-w-0 px-3 text-sm tabular-nums max-sm:h-11 pointer-coarse:text-base md:pointer-fine:text-sm [&::-webkit-calendar-picker-indicator]:hidden",
          text !== null && "peer not-focus:text-transparent",
        )}
        value={typed ?? value ?? ""}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            /* navegador sem seletor: a pessoa digita */
          }
        }}
        onChange={(e) => {
          const next = e.target.value;
          setTyped(next);
          if (valid(next)) onChange(next);
        }}
        onBlur={(e) => {
          if (typed === "" && !e.target.validity.badInput) onChange(null);
          setTyped(null);
        }}
      />
      {text !== null ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm tabular-nums peer-focus:hidden"
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}
