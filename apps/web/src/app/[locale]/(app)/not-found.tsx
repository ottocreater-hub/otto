import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default async function AppNotFound() {
  const t = await getTranslations("app.notFound");
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <EmptyState
        title={t("title")}
        description={t("description")}
        action={
          <Button asChild size="xl">
            <Link href="/dashboard">{t("back")}</Link>
          </Button>
        }
      />
    </main>
  );
}
