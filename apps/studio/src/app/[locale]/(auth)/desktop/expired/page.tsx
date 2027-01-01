import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AuthHeading } from "@/components/auth/auth-heading";
import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/server";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/desktop/expired">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.desktop" });
  return { title: t("expiredTitle") };
}

/** Quem veio do aplicativo e demorou mais que o prazo: diz o que fazer, em vez de abrir o quadro. */
export default async function DesktopExpiredPage({
  params,
}: PageProps<"/[locale]/desktop/expired">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.desktop" });
  return (
    <>
      <AuthHeading title={t("expiredTitle")} description={t("expiredText")} />
      {/* Sem pré-carregamento: a navegação de verdade é que larga o pedido do aplicativo. */}
      <Button asChild size="xl" variant="secondary" className="w-full">
        <Link href={DEFAULT_AFTER_LOGIN} prefetch={false}>
          {t("expiredStay")}
        </Link>
      </Button>
    </>
  );
}
