import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  SCAN_STATUS,
  SEVERITY,
  TEST_STATUS,
  type ScanStatus,
  type Severity,
  type TestStatus,
} from "@/lib/ui/labels";

/** Sempre ícone + texto: cor sozinha nunca basta (acessibilidade). */
export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const t = useTranslations("common.severity");
  const { tone, icon: Icon } = SEVERITY[severity];
  return (
    <Badge variant={tone} className={className}>
      <Icon aria-hidden="true" />
      {t(severity)}
    </Badge>
  );
}

export function TestStatusBadge({ status, className }: { status: TestStatus; className?: string }) {
  const t = useTranslations("common.testStatus");
  const { tone, icon: Icon } = TEST_STATUS[status];
  return (
    <Badge variant={tone} className={className}>
      <Icon aria-hidden="true" />
      {t(status)}
    </Badge>
  );
}

export function ScanStatusBadge({ status, className }: { status: ScanStatus; className?: string }) {
  const t = useTranslations("common.scanStatus");
  const { tone, icon: Icon } = SCAN_STATUS[status];
  return (
    <Badge variant={tone} className={className}>
      {Icon ? (
        <Icon aria-hidden="true" />
      ) : (
        <Spinner
          aria-hidden="true"
          role="presentation"
          className="size-3.5 motion-reduce:animate-none"
        />
      )}
      {t(status)}
    </Badge>
  );
}
