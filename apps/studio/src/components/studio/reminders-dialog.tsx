"use client";

import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { InfoIcon } from "@/components/icons";
import { REMINDER_COPY } from "@/components/studio/reminders-copy";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { REMINDER_APP_VERSION, useReminderSettings } from "@/hooks/use-reminders";
import { cn } from "@/lib/utils";

/** A página da versão mais nova; o aplicativo abre no navegador do computador. */
const DOWNLOAD_URL = "https://github.com/ottocreater-hub/otto/releases/latest";
/** Entre um aviso de teste e outro, para não empilhar. */
const TEST_PAUSE_MS = 3000;

export const OFFSETS = [
  { value: 0, label: "at0" },
  { value: 30, label: "at30" },
  { value: 60, label: "at60" },
] as const;

/** `returnTo` recebe o foco quando o diálogo fecha (quem abriu pode já ter sumido, como item de menu). */
type Open = (returnTo: HTMLElement | null) => void;

const RemindersContext = createContext<Open | null>(null);

/** Abre o diálogo "Lembretes"; `null` fora do app. */
export const useOpenReminders = () => useContext(RemindersContext);

export function RemindersDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const show = useCallback<Open>((element) => {
    returnTo.current = element;
    setOpen(true);
  }, []);
  return (
    <RemindersContext.Provider value={show}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-y-auto sm:max-w-[520px] sm:p-7 desktop:max-h-[calc(100dvh-var(--strip)-2rem)]"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            returnTo.current?.focus();
          }}
        >
          <RemindersBody onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </RemindersContext.Provider>
  );
}

/** Só existe com o diálogo aberto: fechar limpa a frase do teste. */
function RemindersBody({ onClose }: { onClose: () => void }) {
  const t = useTranslations("studio.reminders");
  const { on, offset, setOn, setOffset, state, saveFailed, sendTest } = useReminderSettings();
  const copy = REMINDER_COPY[state];
  const [result, setResult] = useState<"sent" | "failed" | null>(null);
  const [cooling, setCooling] = useState(false);

  async function test() {
    if (cooling) return;
    setCooling(true);
    window.setTimeout(() => setCooling(false), TEST_PAUSE_MS);
    // Apaga e escreve de novo, para o leitor de tela repetir.
    setResult(null);
    setResult(await sendTest({ title: t("testTitle"), body: t("testBody") }));
  }

  return (
    <>
      <DialogTitle className="text-xl leading-7 font-semibold">{t("title")}</DialogTitle>

      <div className="mt-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor="reminders-on" className="block text-[15px] leading-6 font-medium">
            {t("switch")}
          </label>
          <p id="reminders-scope" className="text-[13px] leading-[18px] text-muted-foreground">
            {t("scope")}
          </p>
        </div>
        <Switch
          id="reminders-on"
          checked={on}
          onCheckedChange={setOn}
          aria-describedby="reminders-scope"
        />
      </div>

      {on ? (
        <ToggleGroup
          type="single"
          spacing={1}
          value={String(offset)}
          aria-label={t("when")}
          onValueChange={(v) => {
            const next = OFFSETS.find((o) => String(o.value) === v);
            if (next) setOffset(next.value);
          }}
          className="mt-4 w-full shrink-0 rounded-[12px] bg-muted p-1"
        >
          {OFFSETS.map((o) => (
            <ToggleGroupItem
              key={o.value}
              value={String(o.value)}
              className="h-9 min-w-0 flex-1 rounded-[9px]! px-1 hover:bg-background/60 data-[state=on]:bg-accent data-[state=on]:font-semibold data-[state=on]:text-accent-foreground max-md:h-11 max-[359px]:flex-auto max-[359px]:text-[13px]"
            >
              {t(o.label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      <div className="mt-3 flex gap-2.5 rounded-[10px] bg-muted p-3 text-[13px] leading-[19px]">
        <InfoIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
        <p>{copy.box.map((key) => t(key)).join(" ")}</p>
      </div>

      {/* Fica sempre na página, para o leitor de tela anunciar o que aparecer. */}
      <div
        role="status"
        className={cn(
          "text-[13px] leading-[18px] text-muted-foreground",
          copy.status.length > 0 && "mt-3",
          copy.download && "flex flex-wrap items-center justify-between gap-2",
          copy.warning && "text-warning",
        )}
      >
        <div className="grid gap-1.5">
          {copy.status.map((key) => (
            <p key={key}>{key === "oldApp" ? t(key, { version: REMINDER_APP_VERSION }) : t(key)}</p>
          ))}
        </div>
        {copy.download ? (
          <Button asChild variant="secondary" size="sm" className="h-9 max-sm:h-11">
            <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer">
              {t("download")}
            </a>
          </Button>
        ) : null}
      </div>
      {saveFailed ? (
        <p role="alert" className="mt-3 text-[13px] leading-[18px] text-warning">
          {t("saveError")}
        </p>
      ) : null}

      {on && copy.test ? (
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            // `aria-disabled`, não `disabled`: o foco continua no botão durante a pausa.
            aria-disabled={cooling}
            className="mt-3 h-9 shrink-0 self-start aria-disabled:opacity-50 max-sm:h-11 max-sm:self-stretch"
            onClick={() => void test()}
          >
            {t("test")}
          </Button>
          <p
            role="status"
            className={cn(
              "text-[13px] leading-[18px] text-muted-foreground",
              result !== null && "mt-2",
              result === "failed" && "text-warning",
            )}
          >
            {result === "failed"
              ? t("testError")
              : result === "sent"
                ? // No Mac a ajuda já está logo acima.
                  state === "desktopMac"
                  ? t("testSent")
                  : `${t("testSent")} ${t("testHelp")}`
                : null}
          </p>
        </>
      ) : null}

      <DialogFooter className="mt-5">
        <Button type="button" variant="secondary" className="max-sm:h-11" onClick={onClose}>
          {t("close")}
        </Button>
      </DialogFooter>
    </>
  );
}
