import { UnlinkIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Aviso quando o usuário chega de um link inválido/expirado (?error=link_expired). */
export async function LinkErrorNotice({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { error } = await searchParams;
  if (error !== "link_expired") return null;
  return <LinkExpiredAlert />;
}

function LinkExpiredAlert() {
  const t = useTranslations("auth.linkExpired");
  return (
    <Alert variant="destructive" className="mb-6">
      <UnlinkIcon aria-hidden="true" />
      <AlertDescription>{t("message")}</AlertDescription>
    </Alert>
  );
}
