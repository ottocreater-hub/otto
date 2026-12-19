"use client";

import { Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { apiErrorKey } from "@/lib/ui/labels";

/** Aviso dispensável no topo da página do projeto (`?error=`), spec 05 §1.4. Texto sempre do `code`. */
export function ProjectNotice({
  projectId,
  code,
  activeScanId,
}: {
  projectId: string;
  code: string;
  activeScanId: string | null;
}) {
  const t = useTranslations("project.notice");
  const tError = useTranslations("errors.api");
  const router = useRouter();
  const [open, setOpen] = useState(true);
  if (!open) return null;

  function dismiss() {
    setOpen(false);
    router.replace(`/projects/${projectId}`, { scroll: false });
  }

  return (
    <Alert className="relative mb-6 pr-12">
      <Info aria-hidden="true" />
      <AlertDescription>
        <p>
          {tError(apiErrorKey(code))}
          {code === "scan_already_active" && activeScanId ? (
            <>
              {" "}
              <Link href={`/scans/${activeScanId}`} className="font-medium text-foreground">
                {t("viewRunning")}
              </Link>
            </>
          ) : null}
        </p>
      </AlertDescription>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("dismiss")}
        className="absolute top-1.5 right-1.5"
        onClick={dismiss}
      >
        <X aria-hidden="true" />
      </Button>
    </Alert>
  );
}
