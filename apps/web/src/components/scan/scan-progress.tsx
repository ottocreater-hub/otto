"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { DinoMascot } from "@/components/brand/dino-mascot";
import { CancelScanButton } from "@/components/scan/cancel-scan-button";
import { ChecksList } from "@/components/scan/checks-list";
import { StepTrail } from "@/components/scan/step-trail";
import { UrlText } from "@/components/scan/url-text";
import { Card } from "@/components/ui/card";
import { apiRequest } from "@/lib/client/api";
import { elapsedSeconds } from "@/lib/scan/progress";
import { formatClock } from "@/lib/ui/format";
import type { ScanStatus } from "@/lib/ui/labels";

const POLL_MS = 3000;
const FINAL: readonly ScanStatus[] = ["completed", "failed", "cancelled"];

type Live = {
  status: ScanStatus;
  started_at: string | null;
  cancel_requested_at: string | null;
};

function subscribeClock(onTick: () => void) {
  const t = setInterval(onTick, 1000);
  return () => clearInterval(t);
}

/** Relógio local de 1 s. No servidor (e na hidratação) vale `null`, então não há divergência de texto. */
function useSecondsClock(): number | null {
  const tick = useSyncExternalStore(
    subscribeClock,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
  return tick === null ? null : tick * 1000;
}

type Props = {
  scanId: string;
  projectId: string;
  projectName: string;
  targetUrl: string;
  createdAt: string;
  initial: Live;
};

/**
 * Execução do scan (spec 05 §2): polling de 3 s em `GET /api/scans/{id}`, pausado com a aba oculta;
 * ao chegar a um estado final, `router.refresh()` troca esta tela pelo relatório/estado final.
 */
export function ScanProgress({
  scanId,
  projectId,
  projectName,
  targetUrl,
  createdAt,
  initial,
}: Props) {
  const t = useTranslations("scan.progress");
  const tPhrase = useTranslations("common.scanPhrase");
  const router = useRouter();
  const [live, setLive] = useState<Live>(initial);
  const [cancelRequested, setCancelRequested] = useState(initial.cancel_requested_at !== null);
  const [offline, setOffline] = useState(false);
  const now = useSecondsClock();

  const poll = useCallback(async () => {
    const res = await apiRequest<{ scan: Live }>(`/api/scans/${scanId}`);
    if (!res.ok) {
      if (res.code === "network_error") setOffline(true);
      else if (res.code === "unauthenticated" || res.code === "not_found") router.refresh();
      return;
    }
    setOffline(false);
    const next = res.data.scan;
    setLive({
      status: next.status,
      started_at: next.started_at,
      cancel_requested_at: next.cancel_requested_at,
    });
    if (next.cancel_requested_at) setCancelRequested(true);
    if (FINAL.includes(next.status)) router.refresh();
  }, [scanId, router]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null) timer = setInterval(() => void poll(), POLL_MS);
    };
    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void poll();
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [poll]);

  const status = live.status;
  const phraseKey =
    status === "queued" || status === "validating" || status === "analyzing" ? status : "running";
  const phrase = cancelRequested ? t("stopping") : tPhrase(phraseKey);
  const elapsed =
    now === null
      ? "–:––"
      : formatClock(elapsedSeconds({ started_at: live.started_at, created_at: createdAt }, now));
  const cancelButton = (className?: string) => (
    <CancelScanButton
      scanId={scanId}
      cancelling={cancelRequested}
      onRequested={() => setCancelRequested(true)}
      onFailed={() => setCancelRequested(false)}
      className={className}
    />
  );

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pt-8 pb-28 md:px-8 md:pt-12 md:pb-12">
      <header className="flex items-end justify-between gap-4 pb-6">
        <div className="min-w-0 text-sm font-medium text-muted-foreground">
          <nav aria-label={t("breadcrumb")} className="truncate">
            <Link href="/dashboard" className="hover:text-foreground hover:underline">
              {t("dashboard")}
            </Link>{" "}
            /{" "}
            <Link href={`/projects/${projectId}`} className="hover:text-foreground hover:underline">
              {projectName}
            </Link>{" "}
            / <span aria-current="page">{t("scan")}</span>
          </nav>
          <h1 className="sr-only">{t("heading")}</h1>
        </div>
        <div className="max-md:hidden">{cancelButton()}</div>
      </header>

      <Card className="items-center px-5 py-10 text-center md:py-14">
        <DinoMascot pose="scanning" className="w-32 md:w-48" sizes="192px" priority />
        <p
          role="status"
          aria-live="polite"
          className="mt-6 max-w-[28ch] font-display text-xl font-semibold tracking-[-0.02em] text-balance md:max-w-none md:text-[28px]"
        >
          {phrase}
        </p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted-foreground">
          <UrlText url={targetUrl} />
          <span aria-hidden="true">·</span>
          <span>
            {t.rich("started", {
              time: elapsed,
              num: (chunks) => <span className="tabular-nums">{chunks}</span>,
            })}
          </span>
        </p>
        <StepTrail status={status} />
        {offline ? (
          <p role="status" className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
            <WifiOff aria-hidden="true" className="size-4" />
            {t("offline")}
          </p>
        ) : null}
      </Card>

      <ChecksList status={status} />
      <p className="mt-4 text-center text-sm text-muted-foreground">{t("leave")}</p>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        {cancelButton("w-full h-11")}
      </div>
    </main>
  );
}
