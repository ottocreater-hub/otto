"use client";

import { useCallback, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Entrada da seção quando ela aparece na tela (uma vez). O estado fica no atributo `data-in`, mudado
 * direto no DOM: não há re-render. Sem JavaScript o <noscript> da página mostra tudo; com movimento
 * reduzido não há animação nem estado escondido.
 */
export function Reveal({ className, ...props }: ComponentProps<"div">) {
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.setAttribute("data-in", "");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-reveal=""
      className={cn(
        "opacity-0 data-[in]:animate-in data-[in]:opacity-100 data-[in]:duration-500 data-[in]:ease-dino data-[in]:fade-in data-[in]:slide-in-from-bottom-4 motion-reduce:opacity-100 motion-reduce:data-[in]:animate-none",
        className,
      )}
      {...props}
    />
  );
}
