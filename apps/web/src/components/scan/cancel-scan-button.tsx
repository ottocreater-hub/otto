"use client";

import { Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { apiRequest } from "@/lib/client/api";
import { apiErrorKey } from "@/lib/ui/labels";

/** "Cancel scan" com confirmação (spec 05 §2.4). `cancelling` vem de cima: o polling segue até `cancelled`. */
export function CancelScanButton({
  scanId,
  cancelling,
  onRequested,
  onFailed,
  className,
}: {
  scanId: string;
  cancelling: boolean;
  onRequested: () => void;
  onFailed: () => void;
  className?: string;
}) {
  const t = useTranslations("scan.cancel");
  const tError = useTranslations("errors.api");
  const [open, setOpen] = useState(false);

  async function cancel() {
    onRequested();
    const res = await apiRequest<{ ok: true }>(`/api/scans/${scanId}/cancel`, { method: "POST" });
    if (res.ok) return;
    if (res.code === "scan_not_cancellable") {
      // O scan terminou sozinho: o polling mostra o resultado.
      toast.info(tError(apiErrorKey(res.code)));
      return;
    }
    onFailed();
    toast.error(tError(apiErrorKey(res.code)));
  }

  if (cancelling) {
    return (
      <Button variant="outline" size="lg" disabled className={className}>
        <Spinner data-icon="inline-start" role="presentation" />
        {t("pending")}
      </Button>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="lg" className={className}>
          <Square aria-hidden="true" data-icon="inline-start" />
          {t("button")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("keep")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={cancel}>
            {t("button")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
