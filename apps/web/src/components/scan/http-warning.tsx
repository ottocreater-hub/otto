import { LockOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Aviso para URL `http://` (decisão D5). */
export function HttpWarning() {
  const t = useTranslations("project.httpWarning");
  return (
    <Alert className="border-sev-medium-fg/30 bg-sev-medium text-sev-medium-fg">
      <LockOpen aria-hidden="true" />
      <AlertTitle>{t("title")}</AlertTitle>
      <AlertDescription className="text-sev-medium-fg/90">{t("description")}</AlertDescription>
    </Alert>
  );
}
