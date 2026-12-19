import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { MainNav } from "@/components/app/main-nav";
import { UserMenu } from "@/components/app/user-menu";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

export function AppHeader({ email }: { email: string }) {
  const t = useTranslations("app.header");
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65">
      <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center gap-6 px-5 md:h-16 md:px-8">
        <Wordmark href="/dashboard" />
        <MainNav />
        <div className="ml-auto flex items-center gap-2">
          <Button asChild size="lg" className="hidden sm:inline-flex">
            <Link href="/projects/new">
              <Plus aria-hidden="true" data-icon="inline-start" />
              {t("newProject")}
            </Link>
          </Button>
          <Button asChild size="icon" className="sm:hidden" aria-label={t("newProject")}>
            <Link href="/projects/new">
              <Plus aria-hidden="true" />
            </Link>
          </Button>
          <UserMenu email={email} />
        </div>
      </div>
    </header>
  );
}
