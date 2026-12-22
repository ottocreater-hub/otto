"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { resetPassword } from "@/lib/auth/actions";
import { initialFormState } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@dino/shared/schemas";

export function ResetPasswordForm() {
  const t = useTranslations("auth.reset");
  const tAuth = useTranslations("auth.fields");
  const fieldError = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(resetPassword, initialFormState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FormMessage state={state} />
      <FieldGroup className="gap-5">
        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor="password">{t("newPassword")}</FieldLabel>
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
        <Field data-invalid={errors.confirmPassword ? true : undefined}>
          <FieldLabel htmlFor="confirmPassword">{t("confirmPassword")}</FieldLabel>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            required
            aria-invalid={errors.confirmPassword ? true : undefined}
            aria-describedby={errors.confirmPassword ? "confirm-error" : undefined}
          />
          {errors.confirmPassword ? (
            <FieldError id="confirm-error">{fieldError(errors.confirmPassword)}</FieldError>
          ) : null}
        </Field>
      </FieldGroup>
      <p className="text-[13px] text-muted-foreground">{t("reconnect")}</p>
      <Button type="submit" size="xl" disabled={isPending} className="mt-2 w-full">
        {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
        {isPending ? t("pending") : t("button")}
      </Button>
    </form>
  );
}
