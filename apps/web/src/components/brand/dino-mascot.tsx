import { useTranslations } from "next-intl";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type MascotPose = "hero" | "empty" | "scanning" | "found-bug" | "couldnt-test" | "no-issues";

/**
 * Pose do mascote (WebP 800x800 em /public/brand). O tamanho vem por classe.
 * Regra fixa: `found-bug` nunca quando o Dino não conseguiu testar, `couldnt-test` nunca num bug do app.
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
      src={`/brand/dino-${pose}.webp`}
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
