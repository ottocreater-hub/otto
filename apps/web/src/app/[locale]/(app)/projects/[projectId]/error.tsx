"use client";

import { LoadError } from "@/components/app/load-error";

export default function ProjectError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError kind="project" reset={reset} />;
}
