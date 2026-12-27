"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { DinoMascot, type MascotPose } from "@/components/brand/dino-mascot";
import { Button } from "@/components/ui/button";
import { STATUSES, type CardStatus } from "@/lib/cards/model";
import { cn } from "@/lib/utils";

type Phrase = "funIdea" | "funScript" | "funRecording" | "funEditing" | "funPublished";

const POSES: Record<CardStatus, { pose: MascotPose; phrase: Phrase }> = {
  idea: { pose: "couldnt-test", phrase: "funIdea" },
  script: { pose: "issues", phrase: "funScript" },
  recording: { pose: "scanning", phrase: "funRecording" },
  editing: { pose: "found-bug", phrase: "funEditing" },
  published: { pose: "hero", phrase: "funPublished" },
};

const SWAP =
  "animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none motion-reduce:duration-0";

/** "Oito braços. Uma agenda só.": cada etapa troca a pose do Otto e a frase. */
export function StagePoses() {
  const t = useTranslations("studio");
  const [stage, setStage] = useState<CardStatus>("recording");
  const current = POSES[stage];

  return (
    <div className="grid items-center gap-8 md:grid-cols-2 md:gap-16">
      <div className="mx-auto flex aspect-square w-full max-w-[380px] items-center">
        <div key={stage} className={cn("w-full", SWAP)}>
          <DinoMascot
            pose={current.pose}
            decorative={false}
            sizes="(min-width: 768px) 380px, 90vw"
            className="w-full"
          />
        </div>
      </div>
      <div>
        <h2 className="text-[36px] leading-10 font-semibold tracking-[-0.035em] md:text-[56px] md:leading-[60px]">
          {t("landing.funTitle1")}
          <br />
          {t("landing.funTitle2")}
        </h2>
        <p className="mt-6 max-w-[48ch] text-lg leading-7 text-muted-foreground">
          {t("landing.funText")}
          {/* O convite só vale com os botões abaixo, que somem sem JavaScript. */}
          <span data-needs-js=""> {t("landing.funTap")}</span>
        </p>
        <div data-needs-js="" className="mt-6 flex flex-wrap gap-2">
          {STATUSES.map((status) => (
            <Button
              key={status}
              variant="secondary"
              aria-pressed={stage === status}
              className="rounded-full px-3.5 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90"
              onClick={() => setStage(status)}
            >
              {t(`stage.${status}`)}
            </Button>
          ))}
        </div>
        <p aria-live="polite" className="mt-4 min-h-14 text-lg">
          <span key={stage} className={cn("block", SWAP)}>
            {t(`landing.${current.phrase}`)}
          </span>
        </p>
      </div>
    </div>
  );
}
