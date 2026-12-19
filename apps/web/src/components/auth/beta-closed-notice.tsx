import { Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { waitlistHref } from "@/i18n/links";

/**
 * Aviso do cadastro recusado no beta fechado. Neutro (sem vermelho: a pessoa não errou nada), `role="status"`.
 * "Join the waitlist" é um link interno para a lista de espera, sem e-mail na URL (a pessoa digita de novo lá).
 */
export function BetaClosedNotice({ className }: { className?: string }) {
  const t = useTranslations("auth.betaClosed");
  const locale = useLocale();
  return (
    <Alert role="status" className={className}>
      <Ticket aria-hidden="true" />
      <AlertDescription className="text-foreground">
        {t.rich("message", {
          link: (chunks) => (
            <Link
              href={waitlistHref(locale)}
              className="font-medium text-foreground underline underline-offset-4"
            >
              {chunks}
            </Link>
          ),
        })}
      </AlertDescription>
    </Alert>
  );
}
