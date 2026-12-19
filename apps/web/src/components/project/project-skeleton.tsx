import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function ProjectSkeleton() {
  return (
    <main
      className="mx-auto w-full max-w-[1120px] px-5 pt-8 pb-28 md:px-8 md:pt-12 md:pb-12"
      aria-busy="true"
    >
      <header className="flex flex-col gap-3 pb-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-64" />
      </header>
      <Card className="h-28 py-0">
        <Skeleton className="size-full" />
      </Card>
      <div className="mt-10 flex flex-col gap-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    </main>
  );
}
