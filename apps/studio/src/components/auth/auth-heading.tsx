import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function AuthHeading({
  title,
  description,
  className,
}: {
  title: string;
  description: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-8 flex flex-col gap-2 desktop:mb-6 desktop:text-center", className)}>
      <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.022em] text-balance desktop:text-2xl desktop:leading-[30px]">
        {title}
      </h1>
      <p className="text-[15px] leading-[22px] text-muted-foreground">{description}</p>
    </header>
  );
}

/** Rodapé das telas de auth (ex.: "New to Otto? Create an account"). */
export function AuthFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("mt-8 text-center text-sm text-muted-foreground", className)}>{children}</p>
  );
}

export const authLinkClass =
  // No celular o pseudo-elemento aumenta a área de toque para 44 px sem mexer no desenho.
  "relative max-md:after:absolute max-md:after:-inset-x-2 max-md:after:-inset-y-3.5 rounded-sm font-medium text-link underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";
