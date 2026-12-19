"use client";

import { LoadError } from "@/components/app/load-error";

export default function ScanError({ reset }: { error: Error; reset: () => void }) {
  return <LoadError kind="report" reset={reset} />;
}
