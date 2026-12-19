import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { NewProjectForm } from "@/components/project/new-project-form";
import { ScopeCollapsible } from "@/components/project/scope-collapsible";
import { ScopePanel } from "@/components/project/scope-panel";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { AUTHORIZATION_ITEMS, type AuthorizationEnglish } from "@/lib/ui/authorization-v1";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/projects/new">): Promise<Metadata> {
  return { title: await pageTitle(params, "newProject"), robots: { index: false } };
}

/** O texto de autorização em inglês é o que vale: em es e pt-BR ele vai para o link "Ver em inglês". */
async function loadAuthorizationEnglish(locale: string): Promise<AuthorizationEnglish | null> {
  if (locale === DEFAULT_LOCALE) return null;
  const t = await getTranslations({ locale: DEFAULT_LOCALE, namespace: "authorization.more" });
  return {
    title: t("title"),
    items: AUTHORIZATION_ITEMS.map((id) => ({
      id,
      lead: t(`items.${id}.lead`),
      body: t(`items.${id}.body`),
    })),
    footer: t("footer"),
  };
}

/** O ?url= só pré-preenche o campo (o servidor valida de verdade). Limite de tamanho para não encher o campo. */
async function FormSlot({
  searchParams,
  locale,
}: {
  searchParams: PageProps<"/[locale]/projects/new">["searchParams"];
  locale: string;
}) {
  const params = await searchParams;
  const url = typeof params.url === "string" ? params.url.slice(0, 2048) : undefined;
  const authorizationEnglish = await loadAuthorizationEnglish(locale);
  return <NewProjectForm initialUrl={url} authorizationEnglish={authorizationEnglish} />;
}

export default async function NewProjectPage({
  params,
  searchParams,
}: PageProps<"/[locale]/projects/new">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "newProject" });
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <PageHeader
        eyebrow={
          <nav aria-label={t("breadcrumb")}>
            <Link href="/dashboard" className="hover:text-foreground hover:underline">
              {t("dashboard")}
            </Link>{" "}
            / <span aria-current="page">{t("crumb")}</span>
          </nav>
        }
        title={t("title")}
        description={t("description")}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="p-5 md:p-6">
              <Suspense fallback={<div className="h-96" aria-hidden />}>
                <FormSlot searchParams={searchParams} locale={locale} />
              </Suspense>
            </CardContent>
          </Card>
          <ScopeCollapsible />
        </div>
        <div className="max-lg:hidden">
          <ScopePanel />
        </div>
      </div>
    </main>
  );
}
