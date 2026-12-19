"use client";

import { Play, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { apiRequest } from "@/lib/client/api";
import { apiErrorKey } from "@/lib/ui/labels";
import { cn } from "@/lib/utils";

/** Quem está com o scan ativo do usuário (só pode haver um). */
export type ActiveScanRef = { id: string; projectId: string } | null;

type Props = {
  projectId: string;
  activeScan: ActiveScanRef;
  size?: "sm" | "lg" | "xl";
  variant?: "default" | "outline";
  label?: string;
  icon?: "play" | "retry";
  className?: string;
  /** `query`: volta para /projects/{id}?error=code (a página do projeto mostra o aviso). `toast`: aviso em toast. */
  errorMode?: "toast" | "query";
};

/**
 * "Run scan" (spec 05 §1.3). `POST /api/scans`. Desabilitado com tooltip acessível por teclado
 * (o `disabled` fica dentro de um `span tabIndex=0`) quando já existe um scan ativo.
 */
export function RunScanButton({
  projectId,
  activeScan,
  size = "lg",
  variant = "default",
  label,
  icon = "play",
  className,
  errorMode = "toast",
}: Props) {
  const t = useTranslations("scan.run");
  const tError = useTranslations("errors.api");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const Icon = icon === "retry" ? RotateCw : Play;

  const here = activeScan?.projectId === projectId;
  const elsewhere = activeScan !== null && !here;
  const blockedText = here ? t("blockedHere") : elsewhere ? t("blockedElsewhere") : null;

  async function run() {
    setPending(true);
    const res = await apiRequest<{ scan_id: string }>("/api/scans", {
      method: "POST",
      body: { project_id: projectId },
    });
    if (res.ok) {
      router.push(`/scans/${res.data.scan_id}`);
      return;
    }
    setPending(false);
    if (errorMode === "query") {
      router.replace(`/projects/${projectId}?error=${res.code}`, { scroll: false });
      router.refresh();
    } else if (res.code === "scan_already_active" || res.code === "daily_scan_limit") {
      toast.info(tError(apiErrorKey(res.code)));
    } else {
      toast.error(tError(apiErrorKey(res.code)));
    }
  }

  if (blockedText) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className={cn("inline-flex rounded-lg", className)}>
            <Button
              variant={variant}
              size={size}
              disabled
              className="pointer-events-none w-full"
              aria-describedby={undefined}
            >
              <Icon aria-hidden="true" data-icon="inline-start" />
              {here ? t("running") : (label ?? t("button"))}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{blockedText}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Button variant={variant} size={size} className={className} disabled={pending} onClick={run}>
      {pending ? (
        <>
          <Spinner data-icon="inline-start" role="presentation" />
          {t("starting")}
        </>
      ) : (
        <>
          <Icon aria-hidden="true" data-icon="inline-start" />
          {label ?? t("button")}
        </>
      )}
    </Button>
  );
}
