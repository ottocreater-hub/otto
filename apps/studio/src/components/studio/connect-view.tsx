"use client";

import { CheckIcon, CopyIcon, KeyIcon, PlusIcon } from "@/components/icons";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useCards } from "@/components/studio/cards-provider";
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TOUCH_TABS_LIST,
  TOUCH_TABS_TRIGGER,
} from "@/components/ui/tabs";
import { getCardsClient } from "@/lib/cards/client";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  connectionStatus,
  createTokenErrorKey,
  TOKEN_COLUMNS,
  TOKEN_PLACEHOLDER,
  type ApiTokenRow,
} from "@/lib/cards/tokens";
import { notifyTokensChanged } from "@/lib/cards/use-connected";
import { formatRelative } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { useUnsavedWork } from "@/lib/auth/use-unsaved-work";

const DESKTOP_FILE_MAC = "~/Library/Application Support/Claude/claude_desktop_config.json";
const DESKTOP_FILE_WINDOWS = "%APPDATA%\\Claude\\claude_desktop_config.json";
const LOCAL_CONNECTOR_GUIDE =
  "https://github.com/ottocreater-hub/otto/blob/main/apps/mcp/README.md";

/** O painel da aba recebe o foco pelo teclado: precisa mostrar onde ele está. */
const PANEL_FOCUS =
  "rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring focus-visible:outline-solid";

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
  className,
}: {
  text: string;
  label: string;
  onCopied?: () => void;
  variant?: "outline" | "default" | "ghost";
  className?: string;
}) {
  const t = useTranslations("studio.connect");
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      className={className}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          onCopied?.();
          window.setTimeout(() => setDone(false), 2000);
        }
      }}
    >
      {done ? (
        <CheckIcon aria-hidden="true" data-icon="inline-start" />
      ) : (
        <CopyIcon aria-hidden="true" data-icon="inline-start" />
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
    <div className="grid gap-3 rounded-lg bg-muted p-4">
      <pre className="font-mono text-[13px] leading-5 whitespace-pre-wrap [overflow-wrap:anywhere]">
        <code>
          {parts.map((part, i) => (
            <span key={i}>
              {part}
              {i < parts.length - 1 ? (
                <mark className="rounded bg-background px-1 font-semibold text-warning">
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
        <CopyButton text={plain} label={t("copyTemplate")} className="bg-background" />
        {!withToken ? (
          <span className="text-[13px] text-muted-foreground">{t("noTokenHint")}</span>
        ) : null}
      </div>
    </div>
  );
}

/** Título de um passo: o número num círculo, que vira um visto quando o passo já aconteceu. */
function StepTitle({
  id,
  step,
  done,
  children,
}: {
  id: string;
  step: number;
  done: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("studio.onboarding.checklist");
  return (
    <h2
      id={id}
      className="flex items-center gap-3 text-xl leading-[26px] font-semibold tracking-[-0.01em]"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
          done ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground",
        )}
      >
        {done ? <CheckIcon className="size-4" /> : step}
      </span>
      <span className="sr-only">{`${step}. `}</span>
      {children}
      {done ? <span className="sr-only">{`: ${t("done")}`}</span> : null}
    </h2>
  );
}

export function ConnectView({ mcpUrl }: { mcpUrl: string }) {
  const t = useTranslations("studio.connect");
  const locale = useLocale();
  const { cards } = useCards();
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
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A chave ainda à vista não volta depois: conta como texto sem salvar. Só vai para a área de transferência.
  useUnsavedWork({
    pending: () => sessionToken !== null || (dialog === "name" && name.trim() !== ""),
    text: () => (sessionToken ? `${t("tokenLabel")}:\n${sessionToken}` : name.trim()),
  });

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
  // O passo 3 é "peça ao Claude": o sinal real é existir um cartão criado por ele.
  const triedClaude = connected && cards.some((card) => card.source === "mcp");
  const codeCommand = claudeCodeCommand(mcpUrl);
  const desktopConfig = claudeDesktopConfig(mcpUrl);
  // O conector do app do Claude é chamado pelos servidores da Anthropic: só alcança um site público com https.
  const publicSite = mcpUrl.startsWith("https://");

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setCreateError(null);
    const { data, error, status } = await getCardsClient().rpc("create_api_token", {
      p_name: name.trim() || t("defaultName"),
    });
    setBusy(false);
    const token = (data as { token?: unknown } | null)?.token;
    if (error || typeof token !== "string") {
      setCreateError(t(createTokenErrorKey(error, status)));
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
    <div className="grid gap-10">
      <p className="-mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px]">
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-full", connected ? "bg-success" : "bg-muted-foreground")}
        />
        <span className="font-medium">
          {connected
            ? t("connected")
            : connection.state === "waiting"
              ? t("waitingFirstUse")
              : t("notConnected")}
        </span>
        {connection.lastUsedAt ? (
          <span className="text-muted-foreground">
            {t("lastUsedAgo", { when: formatRelative(connection.lastUsedAt, locale, now) })}
          </span>
        ) : null}
      </p>

      {/* Passo 1 */}
      <section aria-labelledby="step1" className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <StepTitle id="step1" step={1} done={connection.state !== "none"}>
              {t("step1")}
            </StepTitle>
            <p className="mt-1 text-[15px] text-muted-foreground">{t("step1Text")}</p>
          </div>
          <Button
            onClick={() => {
              setName("");
              setCreateError(null);
              setDialog("name");
            }}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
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
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <div className="overflow-x-auto border-y">
            <table className="w-full text-sm" aria-label={t("tableLabel")}>
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t("colName")}</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">{t("colPrefix")}</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">{t("colCreated")}</th>
                  <th className="px-3 py-2 font-medium">{t("colLastUsed")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {tokens!.map((row) => (
                  <tr
                    key={row.id}
                    className={cn("border-t", row.revoked_at && "text-muted-foreground")}
                  >
                    <td className="max-w-40 truncate py-2 pr-3 font-medium">
                      {row.name}
                      <span className="block font-mono text-xs font-normal text-muted-foreground sm:hidden">
                        {row.prefix}…
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 font-mono text-xs sm:table-cell">
                      {row.prefix}…
                    </td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      {formatRelative(row.created_at, locale, now)}
                    </td>
                    <td className="px-3 py-2">
                      {row.last_used_at
                        ? formatRelative(row.last_used_at, locale, now)
                        : t("never")}
                    </td>
                    <td className="py-2 text-right">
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
          <StepTitle id="step2" step={2} done={connected}>
            {t("step2")}
          </StepTitle>
          <p className="mt-1 text-[15px] text-muted-foreground">{t("step2Text")}</p>
        </div>
        <Tabs defaultValue="code">
          <TabsList className={TOUCH_TABS_LIST}>
            <TabsTrigger value="code" className={TOUCH_TABS_TRIGGER}>
              {t("tabCode")}
            </TabsTrigger>
            <TabsTrigger value="desktop" className={TOUCH_TABS_TRIGGER}>
              {t("tabDesktop")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="code" className={cn("grid gap-3 pt-2", PANEL_FOCUS)}>
            <p className="text-sm">{t("codeLead")}</p>
            <CodeBlock text={codeCommand} token={sessionToken} />
          </TabsContent>
          <TabsContent value="desktop" className={cn("grid gap-4 pt-2", PANEL_FOCUS)}>
            {publicSite ? (
              <div className="grid gap-3">
                <p className="text-sm">{t("connectorLead")}</p>
                <ol className="grid list-decimal gap-1.5 pl-5 text-sm">
                  <li>{t("connectorStep1")}</li>
                  <li>{t("connectorStep2")}</li>
                  <li>{t("connectorStep3")}</li>
                  <li>{t("connectorStep4")}</li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-4">
                  <code className="min-w-0 flex-1 basis-60 font-mono text-[13px] [overflow-wrap:anywhere]">
                    {mcpUrl}
                  </code>
                  <CopyButton text={mcpUrl} label={t("copyUrl")} className="bg-background" />
                  {sessionToken ? (
                    <CopyButton text={sessionToken} label={t("copyToken")} variant="default" />
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">{t("connectorNote")}</p>
              </div>
            ) : null}
            <details open={!publicSite} className="grid gap-3">
              <summary className="cursor-pointer py-2 text-sm font-medium max-md:py-3">
                {t("fileTitle")}
              </summary>
              <div className="grid gap-3 pt-3">
                <p className="text-sm">{t("fileLead")}</p>
                <ul className="grid gap-1 text-xs text-muted-foreground">
                  <li>
                    {"Mac: "}
                    <code className="font-mono break-all">{DESKTOP_FILE_MAC}</code>
                  </li>
                  <li>
                    {"Windows: "}
                    <code className="font-mono break-all">{DESKTOP_FILE_WINDOWS}</code>
                  </li>
                </ul>
                <CodeBlock text={desktopConfig} token={sessionToken} />
              </div>
            </details>
          </TabsContent>
        </Tabs>
        <p className="flex gap-2 text-[13px] text-muted-foreground">
          <KeyIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("localWarning")}
        </p>
      </section>

      {/* Passo 3 */}
      <section aria-labelledby="step3" className="grid gap-4">
        <div>
          <StepTitle id="step3" step={3} done={triedClaude}>
            {t("step3")}
          </StepTitle>
          <p className="mt-1 text-[15px] text-muted-foreground">{t("tryLead")}</p>
        </div>
        <ul className="divide-y border-y">
          {prompts.map((p) => (
            <li key={p} className="flex items-center justify-between gap-3 py-3">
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

      <details className="border-t pt-2">
        <summary className="cursor-pointer py-2 text-sm font-medium max-md:py-3">
          {t("advancedTitle")}
        </summary>
        <div className="grid gap-2 pt-1 text-sm text-muted-foreground">
          <p>{t("advancedText")}</p>
          <a
            href={LOCAL_CONNECTOR_GUIDE}
            target="_blank"
            rel="noreferrer"
            className="w-fit font-medium text-link underline underline-offset-4 max-md:py-3"
          >
            {t("advancedLink")}
          </a>
        </div>
      </details>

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
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="token-value">{t("tokenLabel")}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="token-value"
                data-no-draft=""
                readOnly
                value={sessionToken ?? ""}
                className="font-mono text-xs pointer-coarse:text-base"
                onFocus={(e) => e.currentTarget.select()}
              />
              <CopyButton text={sessionToken ?? ""} label={t("copy")} />
            </div>
          </div>
          {/* O aviso aparece uma vez só e é também a descrição do diálogo. */}
          <DialogDescription asChild>
            <Alert>
              <AlertDescription>{t("copyNow")}</AlertDescription>
            </Alert>
          </DialogDescription>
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
