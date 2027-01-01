import { AlertIcon, ClockIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { authLinkClass } from "@/components/auth/auth-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { FormState } from "@/lib/auth/form-state";

/**
 * Mensagem geral de um formulário de auth, escolhida pelo `code` da action (nunca por frase).
 * Erro: Alert destrutivo (role=alert). Excesso de tentativas: Alert neutro com relógio (não é culpa
 * do usuário, sem vermelho). `beta_closed` tem aviso próprio (BetaClosedNotice).
 * Com o Google ligado (`social`), duas mensagens passam a citá-lo como possibilidade.
 */
export function FormMessage({
  state,
  social,
  className,
}: {
  state: FormState;
  social?: boolean;
  className?: string;
}) {
  const t = useTranslations("forms.message");
  const tSocial = useTranslations("forms.socialMessage");
  if (state.status !== "error" || !state.code || state.code === "beta_closed") return null;

  const rateLimited = state.code === "rate_limited";
  const code = state.code;
  const rich = {
    link: (chunks: ReactNode) => (
      <Link prefetch={false} href="/login" className={authLinkClass}>
        {chunks}
      </Link>
    ),
  };
  return (
    <Alert variant={rateLimited ? "default" : "destructive"} className={className}>
      {rateLimited ? <ClockIcon aria-hidden="true" /> : <AlertIcon aria-hidden="true" />}
      <AlertDescription>
        {social && (code === "signup_try_login" || code === "invalid_credentials")
          ? tSocial.rich(code, rich)
          : t.rich(code, rich)}
      </AlertDescription>
    </Alert>
  );
}
