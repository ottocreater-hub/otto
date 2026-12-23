"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { authLinkClass } from "@/components/auth/auth-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authorizeDesktop, switchAccount, type DesktopState } from "@/lib/auth/desktop-actions";

const subscribeNothing = () => () => {};

/** O código vale 60 s; depois disso "Abrir o Otto" já não funcionaria. */
const CODE_LIFETIME_MS = 55_000;

export function DesktopAuthorize({
  state,
  challenge,
  email,
}: {
  state: string;
  challenge: string;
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
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      {result.status === "error" ? (
        <Alert variant="destructive">
          <AlertDescription>
            {t(result.code === "rate_limited" ? "rateLimited" : "failed")}
          </AlertDescription>
        </Alert>
      ) : null}

      {open ? (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm">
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
        <button type="submit" className={`${authLinkClass} cursor-pointer text-sm`}>
          {t("otherAccount")}
        </button>
      </form>
    </div>
  );
}
