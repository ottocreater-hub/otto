import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/app/app-header";
import { resolveLocale } from "@/i18n/server";
import { SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * Segunda camada de proteção (a primeira é o src/proxy.ts). Lê a sessão dentro de <Suspense>,
 * como exige o Cache Components. Nada aqui usa "use cache".
 */
async function SessionGate({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  // Sem usuário válido (inclui cookie de usuário apagado): a rota limpa a sessão e vai para /login.
  // `redirect("/login")` aqui não basta: o proxy ainda vê o token assinado e devolve para /dashboard.
  if (!data.user) redirect(SESSION_EXPIRED_PATH);

  return (
    <>
      <AppHeader email={data.user.email ?? ""} />
      {children}
    </>
  );
}

export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <Suspense fallback={<div className="min-h-svh" aria-busy="true" />}>
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}
