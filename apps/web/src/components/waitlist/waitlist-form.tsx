"use client";

import { ArrowRight, CircleCheck, Mail } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import { HoneypotField } from "@/components/waitlist/honeypot-field";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { initialFormState } from "@/lib/auth/form-state";
import { joinWaitlist } from "@/lib/waitlist/actions";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { waitlistErrorCode } from "@/lib/waitlist/constants";
import { cn } from "@/lib/utils";

/** O botão some no sucesso: leva o foco para o aviso, para quem usa teclado não perder o lugar. */
function focusOnMount(el: HTMLElement | null) {
  el?.focus();
}

/**
 * Formulário da lista de espera do beta fechado.
 * - `stacked`: página /waitlist (rótulo visível, campo h-10, botão abaixo).
 * - `pill`: landing (campo e botão juntos, h-14; abaixo de `sm` o botão desce, largura total).
 * `note` é a linha abaixo do formulário e fica ligada ao campo por aria-describedby.
 */
export function WaitlistForm({
  variant,
  note,
  className,
}: {
  variant: "pill" | "stacked";
  note?: "landing" | "privacy";
  className?: string;
}) {
  const t = useTranslations("waitlist");
  const locale = useLocale();
  const fieldErrorText = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(joinWaitlist, initialFormState);
  const uid = useId();
  const inputId = `${uid}-email`;
  const errorId = `${uid}-error`;
  const noteId = `${uid}-note`;
  const fieldError = fieldErrorText(state.fieldErrors?.email);
  const errorCode = waitlistErrorCode(state);
  const errorText = errorCode ? t(`error.${errorCode}`) : null;
  const pill = variant === "pill";

  if (state.status === "success") {
    return (
      <div
        role="status"
        tabIndex={-1}
        ref={focusOnMount}
        className={cn(
          "flex min-h-14 items-center gap-3 text-left outline-none",
          pill && "mx-auto max-w-[600px] justify-center",
          className,
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <CircleCheck aria-hidden="true" className="size-5" />
        </span>
        <p className="text-base text-foreground">{t("done")}</p>
      </div>
    );
  }

  const noteText = note ? t(`note.${note}`) : null;
  const describedBy = [fieldError ? errorId : null, noteText ? noteId : null]
    .filter(Boolean)
    .join(" ");
  const label = isPending ? t("pending") : t("button");
  const spinner = isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null;

  return (
    <div className={cn(pill && "mx-auto max-w-[600px]", className)}>
      <form action={formAction} className="relative">
        {pill ? (
          <>
            <InputGroup className="h-13 rounded-full bg-card pr-1.5 pl-2 sm:h-14 has-[[data-slot=input-group-control]:focus-visible]:ring-3">
              <InputGroupAddon>
                <Mail aria-hidden="true" className="size-5" />
              </InputGroupAddon>
              <InputGroupInput
                id={inputId}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                placeholder={t("emailPlaceholder")}
                aria-label={t("emailLabel")}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={describedBy || undefined}
                defaultValue={state.email}
                className="text-base"
              />
              <InputGroupAddon align="inline-end" className="max-sm:hidden">
                <Button type="submit" size="cta" disabled={isPending} className="h-11 shadow-glow">
                  {spinner}
                  {label}
                  {isPending ? null : <ArrowRight aria-hidden="true" data-icon="inline-end" />}
                </Button>
              </InputGroupAddon>
            </InputGroup>
            <Button
              type="submit"
              size="cta"
              disabled={isPending}
              className="mt-3 w-full shadow-glow sm:hidden"
            >
              {spinner}
              {label}
              {isPending ? null : <ArrowRight aria-hidden="true" data-icon="inline-end" />}
            </Button>
          </>
        ) : (
          <div className="flex flex-col gap-5 text-left">
            <Field data-invalid={fieldError ? true : undefined}>
              <FieldLabel htmlFor={inputId}>{t("emailLabel")}</FieldLabel>
              <Input
                id={inputId}
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder={t("emailPlaceholder")}
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={describedBy || undefined}
                defaultValue={state.email}
              />
              {fieldError ? <FieldError id={errorId}>{fieldError}</FieldError> : null}
            </Field>
            <Button type="submit" size="xl" disabled={isPending} className="w-full">
              {spinner}
              {label}
            </Button>
          </div>
        )}
        <input type="hidden" name="locale" value={locale} />
        <HoneypotField />
        {pill && fieldError ? (
          <FieldError id={errorId} className="mt-3 text-center">
            {fieldError}
          </FieldError>
        ) : null}
      </form>
      <p role="status" className={cn("text-sm text-muted-foreground", errorText && "mt-3")}>
        {errorText}
      </p>
      {noteText ? (
        <p id={noteId} className="mt-3 text-sm text-balance text-muted-foreground">
          {noteText}
        </p>
      ) : null}
    </div>
  );
}
