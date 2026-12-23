import { AlertIcon, ClockIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { authLinkClass } from "@/components/auth/auth-heading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { FormState } from "@/lib/auth/form-state";

/**
 * Mensagem geral de um formulário de auth, escolhida pelo `code` da action (nunca por frase).
 * Erro: Alert destrutivo (role=alert). Excesso de tentativas: Alert neutro com relógio (não é culpa
 * do usuário, sem vermelho). `beta_closed` tem aviso próprio (BetaClosedNotice).
 */
export function FormMessage({ state, className }: { state: FormState; className?: string }) {
  const t = useTranslations("forms.message");
  if (state.status !== "error" || !state.code || state.code === "beta_closed") return null;

  const rateLimited = state.code === "rate_limited";
  return (
    <Alert variant={rateLimited ? "default" : "destructive"} className={className}>
      {rateLimited ? <ClockIcon aria-hidden="true" /> : <AlertIcon aria-hidden="true" />}
      <AlertDescription>
        {t.rich(state.code, {
          link: (chunks) => (
            <Link prefetch={false} href="/login" className={authLinkClass}>
              {chunks}
            </Link>
          ),
        })}
      </AlertDescription>
    </Alert>
  );
}
