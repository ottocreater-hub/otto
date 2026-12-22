"use client";

import { useEffect, useRef } from "react";
import { ChevronDownIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A setinha ao lado do botão de baixar. É um `<details>`: abre e fecha sem JavaScript.
 * Com JavaScript, também fecha no Esc e no clique fora.
 */
export function DownloadMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    function onPointerDown(event: PointerEvent) {
      if (!menu?.contains(event.target as Node)) menu?.removeAttribute("open");
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menu?.open) return;
      menu.removeAttribute("open");
      menu.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <details ref={ref} className="group">
      <summary
        aria-label={label}
        className={cn(
          buttonVariants({ variant: "secondary", size: "cta" }),
          "w-12 cursor-pointer list-none px-0 [&::-webkit-details-marker]:hidden",
        )}
      >
        <ChevronDownIcon
          aria-hidden="true"
          className="transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      {/* Preso ao grupo dos dois botões (o `relative` de fora), para não sair da tela no celular. */}
      <ul className="absolute top-full right-0 z-20 mt-2 w-64 rounded-[16px] border bg-popover p-1.5 text-left text-popover-foreground shadow-float">
        {children}
      </ul>
    </details>
  );
}
