"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isTime } from "@/components/studio/day-time";
import { CloseIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTime, hourOf } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

/** Sem borda em repouso: parece texto até o mouse ou o foco chegar, como o dia ao lado. */
const TIME_BOX =
  "h-9.5 w-[6.5rem] rounded-md border-transparent bg-transparent px-2 text-sm tabular-nums pointer-coarse:text-base shadow-none hover:bg-secondary focus-visible:bg-secondary max-md:h-11 max-md:w-22 md:pointer-fine:text-sm dark:bg-transparent dark:hover:bg-secondary [&::-webkit-calendar-picker-indicator]:hidden";

/**
 * Para os botões ao lado do dia: o campo do dia encolhe ao perder o foco e o botão sairia de baixo do ponteiro
 * antes de o clique terminar.
 */
export const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/**
 * A hora de publicar, ao lado do dia. Sem hora, um botão "Adicionar hora" (nada vem preenchido);
 * com hora, "às 18:00" e o X que a tira. Quem usa só o mostra quando há dia.
 */
export function TimeField({
  value,
  onChange,
  onBlur,
}: {
  value: string | null;
  /** `immediate` é o que não é digitação (o X, ou sair do campo com ele apagado). */
  onChange: (value: string | null, immediate: boolean) => void;
  onBlur?: () => void;
}) {
  const t = useTranslations("studio.card");
  const locale = useLocale();
  const [adding, setAdding] = useState(false);
  /** O que está no campo enquanto se digita: apagar um pedaço da hora não a tira antes de sair. */
  const [typed, setTyped] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  if (value === null && !adding)
    return (
      <Button
        ref={addButton}
        type="button"
        variant="ghost"
        className="h-9.5 px-2 text-sm font-normal text-muted-foreground max-md:h-11"
        onMouseDown={keepFocus}
        onClick={() => setAdding(true)}
      >
        {t("addTime")}
      </Button>
    );

  return (
    <span className="group/time inline-flex items-center gap-0.5 whitespace-nowrap">
      {/* No celular a hora tem a própria linha, sem o "às". */}
      {value ? (
        <span className="text-sm max-md:hidden">{t("timeAt", { hour: hourOf(value) })}</span>
      ) : null}
      <span className="relative inline-flex">
        <Input
          type="time"
          autoFocus={adding}
          aria-label={t("time")}
          className={cn(TIME_BOX, "peer not-focus:text-transparent")}
          value={typed ?? value ?? ""}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker();
            } catch {
              /* navegador sem seletor: a pessoa digita a hora */
            }
          }}
          onChange={(e) => {
            const next = e.target.value;
            setTyped(next);
            if (isTime(next)) onChange(next, false);
          }}
          onBlur={(e) => {
            // Todo apagado tira a hora; pela metade, volta a que estava.
            if (typed === "" && !e.target.validity.badInput && value !== null) onChange(null, true);
            else onBlur?.();
            setTyped(null);
            setAdding(false);
          }}
        />
        {value ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-sm tabular-nums peer-focus:hidden"
          >
            {formatTime(value, locale)}
          </span>
        ) : null}
      </span>
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-7 shrink-0 opacity-0 group-focus-within/time:opacity-100 group-hover/time:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100"
          aria-label={t("clearTime")}
          title={t("clearTime")}
          onMouseDown={keepFocus}
          onClick={() => {
            setTyped(null);
            setAdding(false);
            onChange(null, true);
            // O X some junto com a hora: o foco passa para o que ficou no lugar.
            requestAnimationFrame(() => addButton.current?.focus());
          }}
        >
          <CloseIcon aria-hidden="true" />
        </Button>
      ) : null}
    </span>
  );
}
