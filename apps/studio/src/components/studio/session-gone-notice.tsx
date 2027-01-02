"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isDesktopApp } from "@/lib/auth/desktop";
import { DEFAULT_AFTER_LOGIN, SESSION_EXPIRED_PATH } from "@/lib/auth/paths";
import { sessionWatch } from "@/lib/auth/session-gone";
import { cardSaves } from "@/lib/cards/card-saves";
import { canHoldLeave } from "@/lib/desktop/leave";

/** De quanto em quanto tempo, com a sessão encerrada, olha o que ainda falta. */
const LOOK_MS = 500;

type Labels = Record<
  "body" | "bodyApp" | "copyText" | "signInAgain" | "textCopied" | "copyFailed",
  string
>;

function NoticeBody({ labels }: { labels: Labels }) {
  // No aplicativo não há outra aba: entrar de novo troca esta tela, então o texto é copiado antes.
  const [app] = useState(() => isDesktopApp(navigator.userAgent));
  const [result, setResult] = useState<"textCopied" | "copyFailed" | null>(null);

  async function copy() {
    setResult(null);
    const text = sessionWatch.unsavedText();
    try {
      if (!text) throw new Error("nada para copiar");
      await navigator.clipboard.writeText(text);
      setResult("textCopied");
    } catch {
      setResult("copyFailed");
    }
  }
  function signIn() {
    // A rota limpa o cookie da sessão encerrada e abre o login; sem ela o proxy devolveria para dentro.
    if (app) window.location.assign(SESSION_EXPIRED_PATH);
    else window.open(SESSION_EXPIRED_PATH, "_blank", "noopener");
  }

  const button = "h-9 max-md:h-11 max-md:flex-1";
  const copyButton = (
    <Button
      key="copy"
      type="button"
      variant={app ? "default" : "outline"}
      className={button}
      onClick={() => void copy()}
    >
      {labels.copyText}
    </Button>
  );
  const signInButton = (
    <Button
      key="sign-in"
      type="button"
      variant={app ? "outline" : "default"}
      className={button}
      onClick={signIn}
    >
      {labels.signInAgain}
    </Button>
  );
  return (
    <>
      <p>{app ? labels.bodyApp : labels.body}</p>
      {/* O principal fica à direita. No celular os botões usam a largura toda, por baixo do ícone (que some abaixo de 360 px). */}
      <div className="mt-3 flex justify-end gap-2 min-[360px]:max-md:-ml-6">
        {app ? [signInButton, copyButton] : [copyButton, signInButton]}
      </div>
      <p role="status" className="not-empty:mt-2">
        {result ? labels[result] : null}
      </p>
    </>
  );
}

/** O clique num link que trocaria esta tela (outra aba e âncora não trocam). */
function leavesScreen(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return false;
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!link || link.getAttribute("target") === "_blank" || link.hasAttribute("download"))
    return false;
  return !link.getAttribute("href")?.startsWith("#");
}

/**
 * Sessão encerrada no banco. Sem nada pendente, vai para o login. Com texto sem salvar, fica na tela: um aviso fixo
 * com "Copiar texto" e "Entrar de novo", e nada troca de tela por cima do texto. Se a pessoa entrar de novo com a
 * mesma conta, a fila salva sozinha e o aviso some.
 */
export function SessionGoneNotice() {
  const t = useTranslations("studio.unsaved");
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const count = useRef(0);

  useEffect(() => {
    let shown: string | null = null;
    let timer: number | null = null;
    let left = false;

    const hide = () => {
      if (shown) toast.dismiss(shown);
      shown = null;
    };
    const go = (path: string) => {
      left = true;
      hide();
      window.location.assign(path);
    };
    function look() {
      if (left) return;
      // Outra conta, com ou sem sessão encerrada antes: o texto é da anterior e não vai para esta.
      if (sessionWatch.otherAccount()) {
        cardSaves.clear();
        return go(DEFAULT_AFTER_LOGIN);
      }
      if (!sessionWatch.gone()) {
        hide();
        if (timer !== null) window.clearInterval(timer);
        timer = null;
        return;
      }
      if (!sessionWatch.hasUnsaved()) return go(SESSION_EXPIRED_PATH);
      if (shown) return;
      // Id novo a cada aparição: o sonner ignora um id que acabou de fechar.
      shown = `session-gone-${++count.current}`;
      const t = tRef.current;
      toast.warning(t("signedOut"), {
        id: shown,
        description: (
          <NoticeBody
            labels={{
              body: t("signedOutBody"),
              bodyApp: t("signedOutBodyApp"),
              copyText: t("copyText"),
              signInAgain: t("signInAgain"),
              textCopied: t("textCopied"),
              copyFailed: t("copyFailed"),
            }}
          />
        ),
        // Ver globals.css: no celular o aviso fixo não pode tampar a barra nem o botão "Novo".
        className: "unsaved-toast session-toast",
        duration: Infinity,
        dismissible: false,
      });
    }
    // A primeira olhada espera um instante: quem pediu ainda está tratando a resposta.
    const start = () => {
      if (sessionWatch.gone() || sessionWatch.otherAccount())
        timer ??= window.setInterval(look, LOOK_MS);
    };
    const unsubscribe = sessionWatch.subscribe(start);
    start();

    const onClick = (event: MouseEvent) => {
      if (!sessionWatch.hold() || !leavesScreen(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Recarregar, fechar ou um redirecionamento: a página pergunta antes de perder o texto.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!left && sessionWatch.hold() && canHoldLeave(navigator.userAgent)) event.preventDefault();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      unsubscribe();
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (timer !== null) window.clearInterval(timer);
      hide();
    };
  }, []);

  return null;
}
