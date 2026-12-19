import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Sem texto de propósito: a tela de carregamento é o fallback do Suspense e renderiza fora do layout do idioma;
 * ler o idioma aqui tornaria a rota dinâmica fora de um Suspense.
 */
export default function DashboardLoading() {
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12" aria-busy="true">
      <div className="pb-6">
        <Skeleton className="h-9 w-48 md:h-10" />
        <Skeleton className="mt-2 h-5 w-72 max-w-full" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="gap-4 py-5">
            <CardHeader className="px-5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
            </CardHeader>
            <CardContent className="px-5">
              <Skeleton className="mt-1 h-3 w-24" />
              <Skeleton className="mt-3 h-6 w-24 rounded-md" />
              <Skeleton className="mt-3 h-7 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
