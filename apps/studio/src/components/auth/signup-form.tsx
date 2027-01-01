"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { BetaClosedNotice } from "@/components/auth/beta-closed-notice";
import { CheckInbox, mailTag } from "@/components/auth/check-inbox";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { signUp } from "@/lib/auth/actions";
import { initialFormState } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@otto/shared/schemas";

export function SignUpForm({
  footer,
  social,
  buttons,
}: {
  footer: ReactNode;
  /** Há entrada com o Google (o erro de e-mail já usado passa a citá-la). */
  social?: boolean;
  /** O botão do Google, entre o título e o formulário. */
  buttons?: ReactNode;
}) {
  const t = useTranslations("auth.signup");
  const tAuth = useTranslations("auth.fields");
  const tInbox = useTranslations("auth.checkInbox");
  const fieldError = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(signUp, initialFormState);
  const [dismissed, setDismissed] = useState<typeof state | null>(null);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success" && dismissed !== state) {
    return (
      <CheckInbox onStartOver={() => setDismissed(state)}>
        {tInbox.rich("signupBody", { email: state.email ?? "", mail: mailTag })}
      </CheckInbox>
    );
  }

  return (
    <>
      <AuthHeading title={t("title")} description={t("description")} />
      {state.code === "beta_closed" ? <BetaClosedNotice className="mb-5" /> : null}
      {buttons}
      <form action={formAction} className="flex flex-col gap-5">
        <FormMessage state={state} social={social} />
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
          <Field data-invalid={errors.password ? true : undefined}>
            <FieldLabel htmlFor="password">{tAuth("password")}</FieldLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              minLength={PASSWORD_MIN_LENGTH}
              required
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "password-error" : "password-hint"}
            />
            {errors.password ? (
              <FieldError id="password-error">{fieldError(errors.password)}</FieldError>
            ) : (
              <FieldDescription id="password-hint" className="text-[13px]">
                {tAuth("passwordHint", { min: PASSWORD_MIN_LENGTH })}
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>
        <Button type="submit" size="xl" disabled={isPending} className="mt-2 w-full">
          {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
          {isPending ? t("pending") : t("button")}
        </Button>
      </form>
      {footer}
    </>
  );
}
