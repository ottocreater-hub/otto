"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { InfoIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";

/**
 * A volta do Google que não deu em sessão. Fundo neutro, sem vermelho: a pessoa não errou nada.
 * O texto da recusa é o mesmo para qualquer motivo, para não revelar se o e-mail tem conta.
 */
export function SocialNotice({ reason }: { reason: "cancelled" | "refused" | "failed" }) {
  const t = useTranslations("auth.social");
  const notice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    notice.current?.focus();
    // O Auth repete o erro depois do "#", e o navegador o carrega junto no redirecionamento.
    if (window.location.hash.includes("error=")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  return (
    <Alert ref={notice} tabIndex={-1} className="mb-5 border-transparent bg-muted outline-none">
      <InfoIcon aria-hidden="true" />
      <AlertDescription className="text-foreground">
        {t(reason, { provider: "Google" })}
      </AlertDescription>
    </Alert>
  );
}
