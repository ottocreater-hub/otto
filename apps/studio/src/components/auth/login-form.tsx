"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState } from "react";
import { authLinkClass } from "@/components/auth/auth-heading";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { login } from "@/lib/auth/actions";
import { initialFormState } from "@/lib/auth/form-state";
import { cn } from "@/lib/utils";

export function LoginForm({
  next,
  canRecover,
  secondary,
  social,
  autoFocus,
  className,
}: {
  next?: string;
  /** Falso quando o envio de e-mail está desligado: não há o que oferecer. */
  canRecover: boolean;
  /** Dentro do aplicativo o botão principal é o "Entrar pelo navegador", acima. */
  secondary?: boolean;
  /** Há entrada com o Google (os erros passam a citá-la). */
  social?: boolean;
  /** Formulário aberto por um botão: o foco vai direto para o e-mail. */
  autoFocus?: boolean;
  /** Espaço entre os blocos (a entrada do aplicativo é mais junta). */
  className?: string;
}) {
  const t = useTranslations("auth.login");
  const tAuth = useTranslations("auth.fields");
  const fieldError = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(login, initialFormState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className={cn("flex flex-col gap-5", className)}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormMessage state={state} social={social} />
      <FieldGroup className={cn("gap-5", className)}>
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
            autoFocus={autoFocus}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
          {errors.email ? (
            <FieldError id="email-error">{fieldError(errors.email)}</FieldError>
          ) : null}
        </Field>
        <Field data-invalid={errors.password ? true : undefined}>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="password">{tAuth("password")}</FieldLabel>
            {canRecover ? (
              <Link
                // Os segmentos de prefetch das rotas reescritas pelo proxy dão 404; a navegação normal funciona.
                // Vale para todo link entre as telas de conta.
                prefetch={false}
                href="/forgot-password"
                // Cresce mais para cima: embaixo vem o campo da senha.
                className={cn(
                  authLinkClass,
                  "text-sm max-md:after:-top-4.5 max-md:after:-bottom-1.5",
                )}
              >
                {t("forgot")}
              </Link>
            ) : null}
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          {errors.password ? (
            <FieldError id="password-error">{fieldError(errors.password)}</FieldError>
          ) : null}
        </Field>
      </FieldGroup>
      <Button
        type="submit"
        size="xl"
        variant={secondary ? "outline" : "default"}
        disabled={isPending}
        className="mt-2 w-full"
      >
        {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
        {isPending ? t("pending") : t("button")}
      </Button>
    </form>
  );
}
