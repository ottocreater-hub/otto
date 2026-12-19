"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { CheckInbox, mailTag } from "@/components/auth/check-inbox";
import { FormMessage } from "@/components/auth/form-message";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { requestPasswordReset } from "@/lib/auth/actions";
import { initialFormState } from "@/lib/auth/form-state";

export function ForgotPasswordForm({
  top,
  notice,
}: {
  /** "Back to log in", acima do título. */
  top: ReactNode;
  /** Aviso de link expirado, abaixo do título. */
  notice?: ReactNode;
}) {
  const t = useTranslations("auth.forgot");
  const tAuth = useTranslations("auth.fields");
  const tInbox = useTranslations("auth.checkInbox");
  const fieldError = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(requestPasswordReset, initialFormState);
  const [dismissed, setDismissed] = useState<typeof state | null>(null);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success" && dismissed !== state) {
    return (
      <CheckInbox onStartOver={() => setDismissed(state)}>
        {tInbox.rich("forgotBody", { email: state.email ?? "", mail: mailTag })}
      </CheckInbox>
    );
  }

  return (
    <>
      {top}
      <AuthHeading title={t("title")} description={t("description")} />
      {notice}
      <form action={formAction} className="flex flex-col gap-5">
        <FormMessage state={state} />
        <FieldGroup className="gap-5">
          <Field data-invalid={errors.email ? true : undefined}>
            <FieldLabel htmlFor="email">{tAuth("email")}</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder={tAuth("emailPlaceholder")}
              defaultValue={state.email}
              required
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "email-error" : undefined}
            />
            {errors.email ? (
              <FieldError id="email-error">{fieldError(errors.email)}</FieldError>
            ) : null}
          </Field>
        </FieldGroup>
        <Button type="submit" size="xl" disabled={isPending} className="mt-2 w-full">
          {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
          {isPending ? t("pending") : t("button")}
        </Button>
      </form>
    </>
  );
}
