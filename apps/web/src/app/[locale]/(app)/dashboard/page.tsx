import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { PasswordUpdatedToast } from "@/components/app/password-updated-toast";
import { ProjectCard } from "@/components/dashboard/project-card";
import { RunningBanner } from "@/components/dashboard/running-banner";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { pageTitle, resolveLocale } from "@/i18n/server";
import { getDashboardData } from "@/lib/scan/queries";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/dashboard">): Promise<Metadata> {
  return { title: await pageTitle(params, "dashboard"), robots: { index: false } };
}

export default async function DashboardPage({ params }: PageProps<"/[locale]/dashboard">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "dashboard" });
  const { projects, activeScan } = await getDashboardData();
  const activeProject = activeScan
    ? projects.find((p) => p.project.id === activeScan.project_id)?.project
    : undefined;
  const hasProjects = projects.length > 0;

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12">
      <Suspense fallback={null}>
        <PasswordUpdatedToast />
      </Suspense>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          hasProjects ? (
            <Button asChild size="lg" className="max-md:hidden">
              <Link href="/projects/new">
                <Plus aria-hidden="true" data-icon="inline-start" />
                {t("newProject")}
              </Link>
            </Button>
          ) : null
        }
      />

      {activeScan && activeProject ? (
        <RunningBanner
          projectName={activeProject.name}
          scanId={activeScan.id}
          startedAt={activeScan.started_at ?? activeScan.created_at}
        />
      ) : null}

      {hasProjects ? (
        <section aria-labelledby="projects-heading">
          <h2
            id="projects-heading"
            className="mb-4 font-sans text-sm font-medium text-muted-foreground"
          >
            {t("projects", { count: projects.length })}
          </h2>
          <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
            {projects.map(({ project, latest }) => (
              <ProjectCard
                key={project.id}
                project={project}
                latest={latest}
                activeScan={
                  activeScan ? { id: activeScan.id, projectId: activeScan.project_id } : null
                }
              />
            ))}
          </div>
        </section>
      ) : (
        <EmptyState
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <div className="flex flex-col items-center gap-3">
              <Button asChild size="xl">
                <Link href="/projects/new">
                  <Plus aria-hidden="true" data-icon="inline-start" />
                  {t("empty.cta")}
                </Link>
              </Button>
              <p className="text-xs text-muted-foreground">{t("empty.note")}</p>
            </div>
          }
        />
      )}
    </main>
  );
}
