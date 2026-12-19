import {
  AtSign,
  BriefcaseBusiness,
  Camera,
  CircleCheck,
  FileText,
  Lightbulb,
  Music2,
  Play,
  Scissors,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { CardStatus, Platform } from "@/lib/cards/model";

/**
 * Aparência de cada etapa e de cada rede, num lugar só. O texto vem do i18n (`studio.stage.*`,
 * `studio.platform.*`). As classes são literais para o Tailwind enxergar. O banco usa `recording`;
 * o token de cor da Marina chama `filming`.
 */
export const STAGE_STYLE: Record<
  CardStatus,
  { icon: LucideIcon; badge: string; dot: string; column: string }
> = {
  idea: {
    icon: Lightbulb,
    badge: "bg-stage-idea text-stage-idea-fg",
    dot: "bg-stage-idea-dot",
    column: "border-t-stage-idea-dot",
  },
  script: {
    icon: FileText,
    badge: "bg-stage-script text-stage-script-fg",
    dot: "bg-stage-script-dot",
    column: "border-t-stage-script-dot",
  },
  recording: {
    icon: Video,
    badge: "bg-stage-filming text-stage-filming-fg",
    dot: "bg-stage-filming-dot",
    column: "border-t-stage-filming-dot",
  },
  editing: {
    icon: Scissors,
    badge: "bg-stage-editing text-stage-editing-fg",
    dot: "bg-stage-editing-dot",
    column: "border-t-stage-editing-dot",
  },
  published: {
    icon: CircleCheck,
    badge: "bg-stage-published text-stage-published-fg",
    dot: "bg-stage-published-dot",
    column: "border-t-stage-published-dot",
  },
};

export const PLATFORM_STYLE: Record<Platform, { icon: LucideIcon; dot: string }> = {
  tiktok: { icon: Music2, dot: "bg-[#00C2CB]" },
  youtube: { icon: Play, dot: "bg-[#FF4D4D]" },
  instagram: { icon: Camera, dot: "bg-[#D6409F]" },
  x: { icon: AtSign, dot: "bg-foreground" },
  linkedin: { icon: BriefcaseBusiness, dot: "bg-[#2D8CDB]" },
};
