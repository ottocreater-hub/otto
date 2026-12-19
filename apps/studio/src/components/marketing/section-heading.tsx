import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Abertura de seção da landing: eyebrow + H2 + 1 frase (spec 02-landing, regras da página). */
export function SectionHeading({
  eyebrow,
  title,
  children,
  centered = false,
  className,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  centered?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(centered && "mx-auto text-center", className)}>
      <p className="font-mono text-xs tracking-[0.14em] text-primary uppercase">{eyebrow}</p>
      <h2
        className={cn(
          "mt-4 max-w-[18ch] font-display text-[40px] leading-[44px] font-semibold tracking-[-0.04em] md:text-[64px] md:leading-[66px]",
          centered && "mx-auto",
        )}
      >
        {title}
      </h2>
      {children ? (
        <p
          className={cn(
            "mt-5 max-w-[56ch] text-lg leading-7 text-muted-foreground",
            centered && "mx-auto",
          )}
        >
          {children}
        </p>
      ) : null}
    </div>
  );
}

/** Container padrão da landing. */
export function Container({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-[1200px] px-5 md:px-8", className)} {...props} />;
}
