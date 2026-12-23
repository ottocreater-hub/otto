import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";
import { FrameSkeleton } from "@/components/studio/frame";
import { StudioShell } from "@/components/studio/studio-shell";
import { resolveLocale } from "@/i18n/server";
import { SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { readPrefs } from "@/lib/onboarding/rules";
import { createClient } from "@/lib/supabase/server";

/**
 * Segunda camada de proteção (a primeira é o src/proxy.ts). Lê a sessão dentro de <Suspense>,
 * como exige o Cache Components. Nada aqui usa "use cache".
 */
async function SessionGate({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  // Sem usuário válido (inclui cookie de usuário apagado): a rota limpa a sessão e vai para /login.
  // `redirect("/login")` aqui não basta: o proxy ainda vê o token assinado e devolve para /today.
  if (!data.user) redirect(SESSION_EXPIRED_PATH);

  return (
    <OnboardingProvider initial={readPrefs(data.user.user_metadata)}>
      <StudioShell email={data.user.email ?? ""}>{children}</StudioShell>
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
