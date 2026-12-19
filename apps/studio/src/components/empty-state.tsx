import type { ReactNode } from "react";
import { DinoMascot, type MascotPose } from "@/components/brand/dino-mascot";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export function EmptyState({
  title,
  description,
  action,
  pose = "empty",
}: {
  title: string;
  description: string;
  action?: ReactNode;
  pose?: MascotPose;
}) {
  return (
    <Empty className="rounded-xl border border-dashed py-12 md:py-16">
      <EmptyHeader>
        <EmptyMedia>
          <DinoMascot pose={pose} className="size-36 md:size-44" sizes="176px" />
        </EmptyMedia>
        <EmptyTitle className="font-display text-xl font-semibold tracking-[-0.02em]">
          {title}
        </EmptyTitle>
        <EmptyDescription className="max-w-[44ch] text-muted-foreground">
          {description}
        </EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
