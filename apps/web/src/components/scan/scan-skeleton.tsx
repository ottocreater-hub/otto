import { Skeleton } from "@/components/ui/skeleton";

/** Carregando relatório/execução (spec 06 §7). */
export function ScanPageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-12" aria-busy="true">
      <Skeleton className="mb-6 h-4 w-56" />
      <div className="flex items-center gap-5 rounded-xl border p-5 md:p-6">
        <Skeleton className="size-24 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-8 w-full max-w-80" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl max-md:col-span-2" />
      </div>
      <Skeleton className="mt-8 aspect-[16/10] max-h-80 w-full rounded-xl" />
    </main>
  );
}
