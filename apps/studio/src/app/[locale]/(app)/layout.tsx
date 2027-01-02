import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccessResetDialog } from "@/components/app/access-reset-dialog";
import { HasPasswordProvider } from "@/components/app/account-access";
import { NoticesProvider } from "@/components/notices/notices-provider";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";
import { FrameSkeleton } from "@/components/studio/frame";
import { StudioShell } from "@/components/studio/studio-shell";
import { resolveLocale } from "@/i18n/server";
import { parseAccountAccess, SESSION_GONE_CODE } from "@/lib/auth/access";
import { SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { readPrefs } from "@/lib/onboarding/rules";
import { createClient } from "@/lib/supabase/server";
import { pendingEntry, readSeen } from "@/lib/whats-new/rules";

/**
 * Segunda camada de proteção (a primeira é o src/proxy.ts). Lê a sessão dentro de <Suspense>,
 * como exige o Cache Components. Nada aqui usa "use cache".
 */
async function SessionGate({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const [{ data }, account] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("account_access"),
  ]);
  // Sem usuário válido (inclui cookie de usuário apagado) ou sessão já encerrada no banco: a rota limpa a
  // sessão e vai para /login. `redirect("/login")` aqui não basta: o proxy ainda vê o token assinado e
  // devolve para /today.
  if (!data.user || account.error?.code === SESSION_GONE_CODE) redirect(SESSION_EXPIRED_PATH);
  // Outra falha só esconde "Criar senha" e o aviso: o quadro abre do mesmo jeito.
  const access = parseAccountAccess(account.data);

  return (
    <OnboardingProvider account={data.user.id} initial={readPrefs(data.user.user_metadata)}>
      <HasPasswordProvider value={access?.hasPassword ?? true}>
        <NoticesProvider
          pending={pendingEntry(readSeen(data.user.user_metadata), data.user.created_at)}
        >
          <StudioShell email={data.user.email ?? ""}>{children}</StudioShell>
        </NoticesProvider>
        {access?.reset ? <AccessResetDialog account={data.user.id} reset={access.reset} /> : null}
      </HasPasswordProvider>
    </OnboardingProvider>
  );
}

export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<FrameSkeleton />}>
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}
