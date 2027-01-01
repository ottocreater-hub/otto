import { useTranslations } from "next-intl";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type MascotPose =
  "hero" | "idea" | "script" | "recording" | "editing" | "published" | "done" | "empty" | "lost";

/**
 * Pose do mascote (PNG 800x800, fundo transparente, em /public/brand). O tamanho vem por classe.
 * hero: acenando; idea, script, recording, editing e published: uma por etapa do cartão;
 * done: tudo pronto; empty: dentro da caixa vazia; lost: perdido, com interrogações.
 * Imagem trocada ganha nome novo (otto5-...), para o cache não mostrar a antiga.
 */
export function OttoMascot({
  pose,
  className,
  decorative = true,
  priority = false,
  sizes = "256px",
}: {
  pose: MascotPose;
  className?: string;
  decorative?: boolean;
  priority?: boolean;
  sizes?: string;
}) {
  const t = useTranslations("common.mascot");
  return (
    <Image
      src={`/brand/otto4-${pose}.png`}
      alt={decorative ? "" : t(pose)}
      width={800}
      height={800}
      sizes={sizes}
      priority={priority}
      className={cn(
        "h-auto select-none",
        pose === "recording" && "animate-otto-bob motion-reduce:animate-none",
        className,
      )}
    />
  );
}
