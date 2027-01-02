"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { FormMessage } from "@/components/auth/form-message";
import { PasswordInput } from "@/components/auth/password-input";
import { useFieldErrorText } from "@/components/auth/use-field-error";
import { InfoIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { createPassword, resetPassword } from "@/lib/auth/actions";
import { initialFormState, type FormState } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@otto/shared/schemas";

/**
 * Sem internet, a chamada da action falha no navegador (`TypeError` do fetch) e a tela virava o erro genérico. Aqui vira
 * um aviso no próprio formulário. O resto, inclusive o `redirect` (que chega como erro), segue adiante.
 */
function noticeLostConnection(action: typeof resetPassword): typeof resetPassword {
  return async (previous, formData): Promise<FormState> => {
    try {
      return await action(previous, formData);
    } catch (error) {
      if (error instanceof TypeError) return { status: "error", code: "network" };
      throw error;
    }
  };
}

/**
 * Senha nova (link do e-mail) e, com `create`, a primeira senha de quem entra com o Google. `account` é o id
 * de quem está logado quando a tela abre: a action recusa se, no envio, a sessão for de outra conta.
 */
export function ResetPasswordForm(props: { account: string; create?: boolean }) {
  // Cada chegada à tela começa do zero: o Next guarda a tela anterior, com a conta e o aviso de quem a abriu antes.
  const { bfcacheId } = useRouter();
  return <PasswordForm key={bfcacheId} {...props} />;
}

export function PasswordForm({ account, create = false }: { account: string; create?: boolean }) {
  // Fica a conta que abriu o formulário, mesmo que o servidor redesenhe a página já com outra.
  const [openedBy] = useState(account);
  const t = useTranslations("auth.reset");
  const tCreate = useTranslations("auth.createPassword");
  const label = create
    ? {
        password: tCreate("password"),
        confirm: tCreate("confirm"),
        button: tCreate("button"),
        pending: tCreate("pending"),
      }
    : {
        password: t("newPassword"),
        confirm: t("confirmPassword"),
        button: t("button"),
        pending: t("pending"),
      };
  const tAuth = useTranslations("auth.fields");
  const fieldError = useFieldErrorText();
  const [state, formAction, isPending] = useActionState(
    noticeLostConnection(create ? createPassword : resetPassword),
    initialFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FormMessage state={state} />
      <input type="hidden" name="account" value={openedBy} />
      <FieldGroup className="gap-5">
        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor="password">{label.password}</FieldLabel>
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
          <FieldLabel htmlFor="confirmPassword">{label.confirm}</FieldLabel>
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
      {create ? (
        // O aviso vem antes do botão: criar a senha desliga o Claude e os outros aparelhos.
        <Alert role="note" className="border-transparent bg-muted">
          <InfoIcon aria-hidden="true" />
          <AlertDescription className="text-foreground">{tCreate("warning")}</AlertDescription>
        </Alert>
      ) : (
        <p className="text-[13px] text-muted-foreground">{t("reconnect")}</p>
      )}
      <Button type="submit" size="xl" disabled={isPending} className="mt-2 w-full">
        {isPending ? <Spinner data-icon="inline-start" role="presentation" /> : null}
        {isPending ? label.pending : label.button}
      </Button>
    </form>
  );
}
