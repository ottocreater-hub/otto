import { useTranslations } from "next-intl";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type MascotPose =
  "hero" | "empty" | "scanning" | "found-bug" | "couldnt-test" | "no-issues" | "issues";

/** Arquivo da pose. Imagem retocada ganha nome novo, para o cache não mostrar a antiga. */
const poseFile = (pose: MascotPose) => (pose === "hero" ? "hero-2" : pose);

/**
 * Pose do mascote (PNG 800x800, fundo transparente, em /public/brand). O tamanho vem por classe.
 * hero: capa, acenando; empty: triste, caixa vazia; scanning: lupa; found-bug: lupa e joaninha;
 * couldnt-test: dúvida; no-issues: concluído; issues: preocupado, com uma lista.
 */
export function DinoMascot({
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
      src={`/brand/otto3-${poseFile(pose)}.png`}
      alt={decorative ? "" : t(pose)}
      width={800}
      height={800}
      sizes={sizes}
      priority={priority}
      className={cn(
        "h-auto select-none",
        pose === "scanning" && "animate-dino-bob motion-reduce:animate-none",
        className,
      )}
    />
  );
}
