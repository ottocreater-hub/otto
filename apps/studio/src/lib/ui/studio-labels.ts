import {
  CheckCircleIcon,
  DocumentIcon,
  LightbulbIcon,
  ScissorsIcon,
  VideoIcon,
  type Icon,
} from "@/components/icons";
import type { CardStatus } from "@/lib/cards/model";

/**
 * Aparência de cada etapa, num lugar só (os logos das redes ficam em `platform-icon.tsx`). O texto
 * vem do i18n (`studio.stage.*`). As classes são literais para o Tailwind enxergar. O banco usa `recording`;
 * o token de cor da Marina chama `filming`.
 */
export const STAGE_STYLE: Record<CardStatus, { icon: Icon; badge: string; dot: string }> = {
  idea: {
    icon: LightbulbIcon,
    badge: "bg-stage-idea text-stage-idea-fg",
    dot: "bg-stage-idea-dot",
  },
  script: {
    icon: DocumentIcon,
    badge: "bg-stage-script text-stage-script-fg",
    dot: "bg-stage-script-dot",
  },
  recording: {
    icon: VideoIcon,
    badge: "bg-stage-filming text-stage-filming-fg",
    dot: "bg-stage-filming-dot",
  },
  editing: {
    icon: ScissorsIcon,
    badge: "bg-stage-editing text-stage-editing-fg",
    dot: "bg-stage-editing-dot",
  },
  published: {
    icon: CheckCircleIcon,
    badge: "bg-stage-published text-stage-published-fg",
    dot: "bg-stage-published-dot",
  },
};
