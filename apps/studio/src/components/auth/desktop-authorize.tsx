"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { authLinkClass } from "@/components/auth/auth-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authorizeDesktop, switchAccount, type DesktopState } from "@/lib/auth/desktop-actions";

const subscribeNothing = () => () => {};

/** Alvo de foco por código (não é um controle): contorno só para quem está no teclado. */
const focusTargetClass =
  "outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";

/** O código vale 60 s; depois disso "Abrir o Otto" já não funcionaria. */
const CODE_LIFETIME_MS = 55_000;

export function DesktopAuthorize({
  state,
  challenge,
  account,
  email,
}: {
  state: string;
  challenge: string;
  /** Id da conta do `email`: a action não cria código se a sessão já for de outra. */
  account: string;
  email: string;
}) {
  const t = useTranslations("auth.desktop");
  const [result, formAction, isPending] = useActionState<DesktopState, FormData>(authorizeDesktop, {
    status: "idle",
  });
  const [expiredUrl, setExpiredUrl] = useState<string | null>(null);
  // `false` até o React assumir a página: sem JavaScript não daria para abrir o aplicativo.
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  const url = result.status === "ready" ? result.url : null;
  const open = url !== null && url !== expiredUrl;
  // O botão some (ou fica desabilitado) depois de confirmar e o foco cairia no corpo da página.
  const messageRef = useRef<HTMLParagraphElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result.status === "ready") messageRef.current?.focus();
    if (result.status === "error") errorRef.current?.focus();
  }, [result]);

  useEffect(() => {
    if (!url) return;
    window.location.assign(url);
    const timer = setTimeout(() => setExpiredUrl(url), CODE_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [url]);

  const hidden = (
    <>
      <input type="hidden" name="state" value={state} />
      <input type="hidden" name="code_challenge" value={challenge} />
      <input type="hidden" name="account" value={account} />
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {result.status === "error" ? (
        <Alert ref={errorRef} tabIndex={-1} variant="destructive" className={focusTargetClass}>
          <AlertDescription>
            {t(result.code === "rate_limited" ? "rateLimited" : "failed")}
          </AlertDescription>
        </Alert>
      ) : null}

      {open ? (
        <div className="flex flex-col gap-3">
          <p
            ref={messageRef}
            tabIndex={-1}
            role="status"
            className={`rounded-sm text-sm ${focusTargetClass}`}
          >
            {t("returning")}
          </p>
          <Button asChild size="xl" className="w-full">
            <a href={url}>{t("open")}</a>
          </Button>
          <p className="text-[13px] text-muted-foreground">{t("close")}</p>
        </div>
      ) : (
        <form action={formAction} className="flex flex-col gap-3">
          {hidden}
          {url ? <p className="text-sm">{t("retry")}</p> : null}
          <p id="desktop-notice" className="text-sm text-muted-foreground">
            {t("notice")}
          </p>
          <Button
            aria-describedby="desktop-notice"
            type="submit"
            size="xl"
            disabled={!hydrated || isPending}
            className="h-auto min-h-12 w-full py-3 wrap-anywhere whitespace-normal"
          >
            {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
            {isPending ? t("pending") : t("confirm", { email })}
          </Button>
        </form>
      )}

      <form action={switchAccount} className="flex justify-center">
        {hidden}
        {/* 44 px de toque; a margem negativa devolve a sobra e o desenho não muda. */}
        <button
          type="submit"
          className={`${authLinkClass} -my-3 inline-flex min-h-11 cursor-pointer items-center text-sm`}
        >
          {t("otherAccount")}
        </button>
      </form>
    </div>
  );
}
