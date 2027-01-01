"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { OttoMascot } from "@/components/brand/otto-mascot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Entrada do aplicativo de computador: o navegador é o caminho principal; e-mail e senha abrem no mesmo lugar.
 * Depois do clique a frase não muda: o próprio aplicativo mostra a tela de espera.
 */
export function DesktopEntry({
  next,
  canRecover,
  social,
  notice,
}: {
  next?: string;
  canRecover: boolean;
  /** O site tem entrada com o Google: no aplicativo não há botão de marca, só a frase que manda ao navegador. */
  social?: boolean;
  /** Aviso de link vencido: entre a frase e o botão. */
  notice: ReactNode;
}) {
  const t = useTranslations("auth.desktop");
  const tSocial = useTranslations("auth.social");
  const [withPassword, setWithPassword] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const used = useRef(false);

  // Ao voltar do formulário, o foco vai para o botão que o abriu (ao abrir, vai para o e-mail).
  useEffect(() => {
    if (!withPassword && used.current) toggle.current?.focus();
  }, [withPassword]);

  return (
    <div className="flex flex-col items-center text-center">
      <OttoMascot
        pose="hero"
        className={withPassword ? "size-22" : "size-30"}
        sizes="120px"
        priority
      />
      <h1 className="mt-4 text-2xl leading-[30px] font-semibold tracking-[-0.022em] text-balance">
        {t("welcomeTitle")}
      </h1>
      <p className="mt-1.5 text-[15px] leading-[22px] text-muted-foreground">{t("welcomeText")}</p>
      <div className="mt-6 w-full text-left empty:hidden [&_[role=alert]]:mb-0">{notice}</div>
      <div
        className={cn(
          "mt-6 w-full",
          withPassword &&
            "text-left [&_[data-slot=input-group]]:rounded-[10px] [&_[data-slot=input]]:rounded-[10px]",
        )}
      >
        {withPassword ? (
          <LoginForm
            next={next}
            canRecover={canRecover}
            social={social}
            autoFocus
            className="gap-3.5"
          />
        ) : (
          <Button asChild size="xl" className="w-full">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- não é página: o app intercepta */}
            <a href="/desktop/login">{t("loginButton")}</a>
          </Button>
        )}
      </div>
      {social && !withPassword ? (
        <p className="mt-2 text-[13px] text-muted-foreground">{tSocial("appHint")}</p>
      ) : null}
      <Button
        ref={toggle}
        type="button"
        variant="link"
        className="mt-2 h-9 px-3 text-accent-foreground"
        onClick={() => {
          used.current = true;
          setWithPassword(!withPassword);
        }}
      >
        {withPassword ? t("loginButton") : t("usePassword")}
      </Button>
    </div>
  );
}
