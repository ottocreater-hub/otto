import type { ReactNode } from "react";

export function AuthHeading({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-2">
      <h1 className="text-[32px] leading-[38px] font-semibold tracking-[-0.022em] text-balance">
        {title}
      </h1>
      <p className="text-[15px] leading-[22px] text-muted-foreground">{description}</p>
    </header>
  );
}

/** Rodapé das telas de auth (ex.: "New to Otto? Create an account"). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="mt-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export const authLinkClass =
  // No celular o pseudo-elemento aumenta a área de toque para 44 px sem mexer no desenho.
  "relative max-md:after:absolute max-md:after:-inset-x-2 max-md:after:-inset-y-3.5 rounded-sm font-medium text-link underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";
