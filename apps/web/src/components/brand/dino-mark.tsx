import { cn } from "@/lib/utils";

/**
 * Cabeça do Dino (ícone C da Marina). Decorativo: o texto ao lado diz "dino".
 * Os tamanhos vêm por classe (ex.: `size-7`). Com `blink`, os olhos piscam a cada ~4 s.
 */
export function DinoMark({ className, blink = false }: { className?: string; blink?: boolean }) {
  const eyes = (
    <>
      <g fill="#0B0E0C">
        <circle cx="192" cy="352" r="32" />
        <circle cx="320" cy="352" r="32" />
      </g>
      <g fill="#FFFFFF">
        <circle cx="203" cy="340" r="10" />
        <circle cx="331" cy="340" r="10" />
      </g>
    </>
  );

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="40 116 432 352"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <g stroke="#0F3D21" strokeWidth="14" strokeLinejoin="round">
        <g fill="#ADECC2">
          <ellipse cx="256" cy="196" rx="46" ry="66" />
          <ellipse cx="160" cy="236" rx="40" ry="58" transform="rotate(-38 160 236)" />
          <ellipse cx="352" cy="236" rx="40" ry="58" transform="rotate(38 352 236)" />
        </g>
        <path d="M54.48 460 A204 206 0 1 1 457.52 460 Z" fill="#52D07D" />
      </g>
      {blink ? (
        <g className="origin-center animate-dino-blink [transform-box:fill-box] motion-reduce:animate-none">
          {eyes}
        </g>
      ) : (
        eyes
      )}
      <g fill="#FF8A7A">
        <ellipse cx="140" cy="402" rx="30" ry="20" />
        <ellipse cx="372" cy="402" rx="30" ry="20" />
      </g>
      <g fill="#0F3D21">
        <circle cx="246" cy="377" r="5" />
        <circle cx="266" cy="377" r="5" />
      </g>
      <path
        d="M232 396 Q256 420 280 396"
        fill="none"
        stroke="#0B0E0C"
        strokeWidth="11"
        strokeLinecap="round"
      />
    </svg>
  );
}
