import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Locale } from "@/i18n/locales";
import { formatRelative } from "@/lib/ui/format";

export function RunningBanner({
  projectName,
  scanId,
  startedAt,
}: {
  projectName: string;
  scanId: string;
  startedAt: string;
}) {
  const t = useTranslations("dashboard.running");
  const locale = useLocale() as Locale;
  return (
    <Alert
      role="status"
      className="mb-8 flex flex-col items-start gap-3 border-primary/30 bg-accent text-accent-foreground sm:flex-row sm:items-center"
    >
      <Spinner role="presentation" aria-hidden="true" className="size-4" />
      <AlertDescription className="flex-1 text-accent-foreground">
        {t.rich("message", {
          name: projectName,
          time: formatRelative(startedAt, locale),
          strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
        })}
      </AlertDescription>
      <Button asChild variant="outline" size="sm" className="max-sm:w-full">
        <Link href={`/scans/${scanId}`}>
          {t("view")}
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      </Button>
    </Alert>
  );
}
