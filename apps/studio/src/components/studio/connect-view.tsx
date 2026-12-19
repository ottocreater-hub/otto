"use client";

import { Check, Copy, KeyRound, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCardsClient } from "@/lib/cards/client";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  connectionStatus,
  TOKEN_COLUMNS,
  TOKEN_PLACEHOLDER,
  type ApiTokenRow,
} from "@/lib/cards/tokens";
import { notifyTokensChanged } from "@/lib/cards/use-connected";
import { formatRelative } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

const DESKTOP_FILE = "~/Library/Application Support/Claude/claude_desktop_config.json";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function CopyButton({
  text,
  label,
  onCopied,
  variant = "outline",
}: {
  text: string;
  label: string;
  onCopied?: () => void;
  variant?: "outline" | "default" | "ghost";
}) {
  const t = useTranslations("studio.connect");
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          onCopied?.();
          window.setTimeout(() => setDone(false), 2000);
        }
      }}
    >
      {done ? (
        <Check aria-hidden="true" data-icon="inline-start" />
      ) : (
        <Copy aria-hidden="true" data-icon="inline-start" />
      )}
      {done ? t("copied") : label}
    </Button>
  );
}

/** Bloco de código em que o token aparece como `<seu token>` destacado. */
function CodeBlock({ text, token }: { text: string; token: string | null }) {
  const t = useTranslations("studio.connect");
  const parts = text.split(TOKEN_PLACEHOLDER);
  const withToken = token ? text.split(TOKEN_PLACEHOLDER).join(token) : null;
  const plain = text.split(TOKEN_PLACEHOLDER).join(t("placeholder"));
  return (
    <div className="grid gap-2">
      <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-5">
        <code>
          {parts.map((part, i) => (
            <span key={i}>
              {part}
              {i < parts.length - 1 ? (
                <mark className="rounded bg-amber-200 px-1 text-amber-950 dark:bg-amber-400/30 dark:text-amber-100">
                  {t("placeholder")}
                </mark>
              ) : null}
            </span>
          ))}
        </code>
      </pre>
      <div className="flex flex-wrap items-center gap-2">
        {withToken ? (
          <CopyButton
            text={withToken}
            label={t("copyWithToken")}
            variant="default"
            onCopied={() => toast(t("copiedToast"))}
          />
        ) : null}
        <CopyButton text={plain} label={t("copyTemplate")} />
        {!withToken ? (
          <span className="text-xs text-muted-foreground">{t("noTokenHint")}</span>
        ) : null}
      </div>
    </div>
  );
}

export function ConnectView({ nodePath, mcpFile }: { nodePath: string; mcpFile: string }) {
  const t = useTranslations("studio.connect");
  const locale = useLocale();
  const [tokens, setTokens] = useState<ApiTokenRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // O token em claro só existe neste estado, nesta visita. Nunca vai para storage, URL ou log.
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"closed" | "name" | "show">("closed");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<ApiTokenRow | null>(null);
  const [apiUrl, setApiUrl] = useState("http://localhost:3000");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona)
    setApiUrl(window.location.origin);
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await getCardsClient()
      .from("api_tokens")
      .select(TOKEN_COLUMNS)
      .order("created_at", { ascending: false });
    if (!mounted.current) return;
    if (error || !data) {
      setLoadError(true);
      return;
    }
    setLoadError(false);
    setTokens(data as unknown as ApiTokenRow[]);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única ao montar (ou carga inicial assíncrona)
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const connection = tokens
    ? connectionStatus(tokens)
    : { state: "none" as const, lastUsedAt: null };
  const connected = connection.state === "connected";
  const codeCommand = useMemo(
    () => claudeCodeCommand({ node: nodePath, file: mcpFile, apiUrl }),
    [nodePath, mcpFile, apiUrl],
  );
  const desktopConfig = useMemo(
    () => claudeDesktopConfig({ node: nodePath, file: mcpFile, apiUrl }),
    [nodePath, mcpFile, apiUrl],
  );

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCreateError(null);
    const { data, error } = await getCardsClient().rpc("create_api_token", {
      p_name: name.trim() || t("defaultName"),
    });
    setBusy(false);
    const token = (data as { token?: unknown } | null)?.token;
    if (error || typeof token !== "string") {
      setCreateError(
        error?.message.includes("token_limit_reached") ? t("limitError") : t("createError"),
      );
      return;
    }
    setSessionToken(token);
    setDialog("show");
    void load();
    notifyTokensChanged();
  }

  async function revoke(row: ApiTokenRow) {
    const { error } = await getCardsClient().rpc("revoke_api_token", { p_id: row.id });
    setToRevoke(null);
    if (error) toast.error(t("revokeError"));
    else {
      toast(t("revokeDone"));
      void load();
      notifyTokensChanged();
    }
  }

  const prompts = [t("prompt1"), t("prompt2"), t("prompt3")];

  return (
    <div className="mx-auto grid w-full max-w-[760px] gap-10">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={connected ? "default" : "secondary"} className="gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "size-2 rounded-full",
              connected ? "bg-stage-published-dot" : "bg-muted-foreground",
            )}
          />
          {connected
            ? t("connected")
            : connection.state === "waiting"
              ? t("waitingFirstUse")
              : t("notConnected")}
        </Badge>
        {connection.lastUsedAt ? (
          <span className="text-sm text-muted-foreground">
            {t("lastUsedAgo", { when: formatRelative(connection.lastUsedAt, locale, now) })}
          </span>
        ) : null}
      </div>

      {/* Passo 1 */}
      <section aria-labelledby="step1" className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="step1" className="font-display text-xl font-semibold">
              {"1. "}
              {t("step1")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("step1Text")}</p>
          </div>
          <Button
            onClick={() => {
              setName("");
              setCreateError(null);
              setDialog("name");
            }}
          >
            <Plus aria-hidden="true" data-icon="inline-start" />
            {t("generate")}
          </Button>
        </div>

        {tokens === null && !loadError ? (
          <Skeleton className="h-24 w-full rounded-lg" />
        ) : loadError ? (
          <Alert variant="destructive">
            <AlertDescription>{t("loadError")}</AlertDescription>
          </Alert>
        ) : tokens!.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            {t("none")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm" aria-label={t("tableLabel")}>
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{t("colName")}</th>
                  <th className="px-3 py-2 font-medium">{t("colPrefix")}</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">{t("colCreated")}</th>
                  <th className="px-3 py-2 font-medium">{t("colLastUsed")}</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {tokens!.map((row) => (
                  <tr
                    key={row.id}
                    className={cn("border-t", row.revoked_at && "text-muted-foreground")}
                  >
                    <td className="max-w-40 truncate px-3 py-2 font-medium">{row.name}</td>
                    <td className="px-3 py-2 font-mono text-xs">{row.prefix}…</td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      {formatRelative(row.created_at, locale, now)}
                    </td>
                    <td className="px-3 py-2">
                      {row.last_used_at
                        ? formatRelative(row.last_used_at, locale, now)
                        : t("never")}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.revoked_at ? (
                        <Badge variant="secondary">{t("revoked")}</Badge>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive"
                          onClick={() => setToRevoke(row)}
                        >
                          {t("revoke")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t("safety")}</p>
      </section>

      {/* Passo 2 */}
      <section aria-labelledby="step2" className="grid gap-4">
        <div>
          <h2 id="step2" className="font-display text-xl font-semibold">
            {"2. "}
            {t("step2")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("step2Text")}</p>
        </div>
        <Tabs defaultValue="code">
          <TabsList>
            <TabsTrigger value="code">{t("tabCode")}</TabsTrigger>
            <TabsTrigger value="desktop">{t("tabDesktop")}</TabsTrigger>
          </TabsList>
          <TabsContent value="code" className="grid gap-3 pt-2">
            <p className="text-sm">{t("codeLead")}</p>
            <CodeBlock text={codeCommand} token={sessionToken} />
          </TabsContent>
          <TabsContent value="desktop" className="grid gap-3 pt-2">
            <p className="text-sm">{t("desktopLead")}</p>
            <p className="text-xs text-muted-foreground">
              {t("desktopFile")}
              {": "}
              <code className="font-mono">{DESKTOP_FILE}</code>
            </p>
            <CodeBlock text={desktopConfig} token={sessionToken} />
          </TabsContent>
        </Tabs>
        <Alert>
          <KeyRound aria-hidden="true" />
          <AlertDescription>{t("localWarning")}</AlertDescription>
        </Alert>
      </section>

      {/* Passo 3 */}
      <section aria-labelledby="step3" className="grid gap-4">
        <div>
          <h2 id="step3" className="font-display text-xl font-semibold">
            {"3. "}
            {t("step3")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("tryLead")}</p>
        </div>
        <ul className="grid gap-2">
          {prompts.map((p) => (
            <li key={p} className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <span className="text-sm">{`“${p}”`}</span>
              <CopyButton text={p} label={t("copy")} onCopied={() => toast(t("copiedToast"))} />
            </li>
          ))}
        </ul>
        <div>
          <Button asChild variant="outline">
            <Link href="/board">{t("openBoard")}</Link>
          </Button>
        </div>
      </section>

      {/* Dialogo: nome do token */}
      <Dialog open={dialog === "name"} onOpenChange={(o) => !o && setDialog("closed")}>
        <DialogContent>
          <form onSubmit={createToken} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t("dialogTitle")}</DialogTitle>
              <DialogDescription>{t("dialogDescription")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="token-name">{t("tokenName")}</Label>
              <Input
                id="token-name"
                autoFocus
                maxLength={60}
                placeholder={t("tokenNamePh")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {createError ? (
                <p role="alert" className="text-xs text-destructive">
                  {createError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog("closed")}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t("generating") : t("generate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialogo: token mostrado uma vez */}
      <Dialog open={dialog === "show"} onOpenChange={(o) => !o && setDialog("closed")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tokenReadyTitle")}</DialogTitle>
            <DialogDescription>{t("copyNow")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="token-value">{t("tokenLabel")}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="token-value"
                data-no-draft=""
                readOnly
                value={sessionToken ?? ""}
                className="font-mono text-xs"
                onFocus={(e) => e.currentTarget.select()}
              />
              <CopyButton text={sessionToken ?? ""} label={t("copy")} />
            </div>
          </div>
          <Alert>
            <AlertDescription>{t("copyNow")}</AlertDescription>
          </Alert>
          <DialogFooter>
            <Button onClick={() => setDialog("closed")}>{t("done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={toRevoke !== null} onOpenChange={(o) => !o && setToRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("revokeTitle", { name: toRevoke?.name ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{t("revokeText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => toRevoke && void revoke(toRevoke)}
            >
              {t("revoke")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
