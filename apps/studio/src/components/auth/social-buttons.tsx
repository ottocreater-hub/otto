"use client";

import { useTranslations } from "next-intl";
import { Google_Sans } from "next/font/google";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { signInWithProvider } from "@/lib/auth/actions";
import type { SocialProvider } from "@/lib/auth/social";
import { cn } from "@/lib/utils";

// Exigência do botão do Google: Google Sans Medium 14/20, servida pelo próprio site.
const googleSans = Google_Sans({
  subsets: ["latin"],
  weight: "500",
  display: "swap",
  // Não há métricas de fallback para esta fonte no Next: sem isso o build avisa.
  adjustFontFallback: false,
  fallback: ["system-ui", "sans-serif"],
});

/** Cores das regras de marca do Google. */
const BRAND_BUTTON =
  "w-full gap-2.5 border-[#747775] bg-white text-sm leading-5 text-[#1f1f1f] hover:bg-[#f2f2f2] disabled:opacity-60 dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#1f1f20]";

function ProviderButtons({ providers }: { providers: SocialProvider[] }) {
  const t = useTranslations("auth.social");
  const { pending, data } = useFormStatus();
  return providers.map((provider) => (
    <Button
      key={provider}
      type="submit"
      name="provider"
      value={provider}
      variant="outline"
      size="xl"
      disabled={pending}
      className={cn(BRAND_BUTTON, googleSans.className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG oficial da marca, servido como está */}
      <img src="/brand/google-g.svg" alt="" width={20} height={20} className="size-5" />
      {pending && data?.get("provider") === provider ? t("opening") : t(provider)}
    </Button>
  ));
}

/** "Continuar com o Google" e a divisória antes do e-mail e senha. Sem provedor ligado, nada. */
export function SocialButtons({ providers, next }: { providers: SocialProvider[]; next?: string }) {
  const t = useTranslations("auth.social");

  // Voltar do Google pelo botão do navegador traz a página congelada, ainda em "Abrindo…".
  useEffect(() => {
    const thaw = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", thaw);
    return () => window.removeEventListener("pageshow", thaw);
  }, []);

  if (providers.length === 0) return null;
  return (
    <div className="mb-5 flex flex-col gap-5">
      <form action={signInWithProvider} className="flex flex-col gap-3">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <ProviderButtons providers={providers} />
      </form>
      <p className="flex items-center gap-3 text-[13px] text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        {t("or")}
        <span aria-hidden className="h-px flex-1 bg-border" />
      </p>
    </div>
  );
}
