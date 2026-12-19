import type { ReactNode } from "react";

export function AuthHeading({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-2">
      <h1 className="font-display text-[28px] leading-9 font-semibold tracking-[-0.03em]">
        {title}
      </h1>
      <p className="text-[15px] text-muted-foreground">{description}</p>
    </header>
  );
}

/** Rodapé das telas de auth (ex.: "New to Otto? Create an account"). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="mt-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export const authLinkClass =
  "font-medium text-foreground underline-offset-4 hover:underline focus-visible:underline";
