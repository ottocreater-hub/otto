"use client";

import { InfoIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { AuthFooter, authLinkClass } from "@/components/auth/auth-heading";
import { FormMessage } from "@/components/auth/form-message";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { confirmEmailLink } from "@/lib/auth/actions";
import type { EmailLink } from "@/lib/auth/email-link";
import { initialFormState } from "@/lib/auth/form-state";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";

const subscribeNothing = () => () => {};

/**
 * `false` no HTML do servidor e até o React assumir a página. A /confirm responde com `Referrer-Policy: no-referrer`;
 * um POST nativo (antes disso) sairia com `Origin: null` e o Next recusaria a server action.
 */
function useHydrated() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

/** `signedInAs`: e-mail da sessão aberta neste navegador, ou `null` se não há sessão. */
export function ConfirmLinkForm({
  link,
  signedInAs,
}: {
  link: EmailLink;
  signedInAs: string | null;
}) {
  const t = useTranslations("auth.confirmLink");
  const [state, formAction, isPending] = useActionState(confirmEmailLink, initialFormState);
  const hydrated = useHydrated();
  const failed = state.status === "error" && state.code !== "rate_limited";

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FormMessage state={state} />
      {signedInAs !== null ? (
        <Alert>
          <InfoIcon aria-hidden="true" />
          <AlertDescription className="break-words">
            {t("signedIn", { email: signedInAs })}
          </AlertDescription>
        </Alert>
      ) : null}
      <input type="hidden" name="token_hash" value={link.tokenHash} />
      <input type="hidden" name="type" value={link.type} />
      <Button type="submit" size="xl" disabled={!hydrated || isPending} className="w-full">
        {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
        {isPending ? t("pending") : t("button")}
      </Button>
      {signedInAs !== null ? (
        <Button asChild variant="ghost" size="xl" className="w-full">
          <Link href={DEFAULT_AFTER_LOGIN}>{t("stay")}</Link>
        </Button>
      ) : failed && link.type === "recovery" ? (
        <AuthFooter>
          <Link prefetch={false} href="/forgot-password" className={authLinkClass}>
            {t("requestNew")}
          </Link>
        </AuthFooter>
      ) : null}
    </form>
  );
}
