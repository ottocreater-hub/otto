import { MobileMenu } from "@/components/app/app-sidebar";
import { UserMenu } from "@/components/app/user-menu";
import { NewCardButton } from "@/components/studio/new-card-button";
import { Wordmark } from "@/components/wordmark";

/** Cabeçalho só do celular (no desktop a navegação fica na barra lateral). */
export function AppHeader({ email }: { email: string }) {
  return (
    <header className="sticky top-0 z-40 bg-background md:hidden">
      <div className="flex h-14 w-full items-center gap-2 px-3">
        <MobileMenu email={email} />
        <Wordmark href="/today" />
        <div className="ml-auto flex items-center gap-2">
          <NewCardButton />
          <UserMenu email={email} />
        </div>
      </div>
    </header>
  );
}
