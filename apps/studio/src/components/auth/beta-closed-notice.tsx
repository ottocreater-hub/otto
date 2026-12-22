import { TicketIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";

/**
 * Aviso do cadastro recusado no beta fechado. Neutro (sem vermelho: a pessoa não errou nada), `role="status"`.
 * Texto puro: o Studio não tem página de lista de espera, então não há link.
 */
export function BetaClosedNotice({ className }: { className?: string }) {
  const t = useTranslations("auth.betaClosed");
  return (
    <Alert role="status" className={className}>
      <TicketIcon aria-hidden="true" />
      <AlertDescription className="text-foreground">{t("message")}</AlertDescription>
    </Alert>
  );
}
