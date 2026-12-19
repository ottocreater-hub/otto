import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 pb-6 md:flex-row md:items-end md:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <div className="text-sm font-medium text-muted-foreground">{eyebrow}</div>
        ) : null}
        <h1 className="font-display text-[28px] leading-9 font-semibold tracking-[-0.03em] md:text-4xl md:leading-10">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-[60ch] text-[15px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex gap-2 max-md:[&>*:only-child]:w-full">{actions}</div> : null}
    </header>
  );
}
