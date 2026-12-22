import { cn } from "@/lib/utils";

/** Ícone do Otto (polvo). Decorativo: o texto ao lado diz "otto". O tamanho vem por classe (ex.: `size-7`). */
export function DinoMark({ className }: { className?: string; blink?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/otto3-mark.png"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
