"use client";

import { LoadError } from "@/components/app/load-error";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError kind="projects" reset={reset} />;
}
