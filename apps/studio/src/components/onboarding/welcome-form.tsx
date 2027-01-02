"use client";

import { CheckIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { OttoMascot } from "@/components/brand/otto-mascot";
import { LAST_PLATFORM_KEY } from "@/components/studio/card-editor";
import { PlatformIcon } from "@/components/studio/platform-icon";
import { Button } from "@/components/ui/button";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";
import { todayLocal } from "@/lib/cards/calendar";
import { PLATFORMS, type Platform } from "@/lib/cards/model";
import { finishOnboarding, type WelcomeState } from "@/lib/onboarding/actions";
import { cn } from "@/lib/utils";

const CHOICES = ["examples", "connect", "blank"] as const;
const INITIAL: WelcomeState = { error: false };

/**
 * Boas-vindas em 2 passos: uma pergunta por vez, sempre com "Pular". `account` é o id de quem está logado quando a
 * tela abre: a action não grava nada se, no envio, a sessão for de outra conta.
 */
export function WelcomeForm({ account }: { account: string }) {
  // Fica a conta que abriu o formulário, mesmo que o servidor redesenhe a página já com outra.
  const [openedBy] = useState(account);
  const t = useTranslations("studio.onboarding.welcome");
  const tPlatform = useTranslations("studio.platform");
  const [step, setStep] = useState<1 | 2>(1);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [state, formAction, pending] = useActionState(finishOnboarding, INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Outra conta entrou neste navegador: vai para Hoje dela, numa carga nova (sem as escolhas desta).
  useEffect(() => {
    if (state.otherAccount) window.location.assign(DEFAULT_AFTER_LOGIN);
  }, [state]);

  // Ao trocar de passo o foco vai para a nova pergunta (teclado e leitor de tela).
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  function goTo(next: 1 | 2) {
    moved.current = true;
    setStep(next);
  }

  function toggle(platform: Platform) {
    setPlatforms((list) =>
      list.includes(platform) ? list.filter((p) => p !== platform) : [...list, platform],
    );
  }

  function submit(formData: FormData) {
    formData.set("today", todayLocal());
    // A primeira rede escolhida vira a rede do próximo cartão neste navegador também.
    if (platforms[0]) {
      try {
        window.localStorage.setItem(LAST_PLATFORM_KEY, platforms[0]);
      } catch {
        /* sem armazenamento: vale a preferência da conta */
      }
    }
    formAction(formData);
  }

  return (
    <form action={submit} className="flex w-full flex-col gap-10">
      {/* No alto à direita e primeiro na ordem do teclado. */}
      <Button
        type="submit"
        name="start"
        value="skip"
        variant="link"
        size="lg"
        disabled={pending}
        className="absolute top-3 right-3 min-h-11 px-3 md:top-4 md:right-6 desktop:top-2 desktop:right-[calc(var(--win-right)+12px)] desktop:min-h-8"
      >
        {t("skip")}
      </Button>
      <input type="hidden" name="account" value={openedBy} />
      {platforms.map((p) => (
        <input key={p} type="hidden" name="platform" value={p} />
      ))}

      <div className="space-y-4">
        <OttoMascot pose="hero" className="size-[120px]" sizes="120px" priority />
        <div className="space-y-2">
          {/* Só desenho: o texto logo abaixo diz o passo, a cor nunca fala sozinha. */}
          <div aria-hidden="true" className="flex w-[120px] gap-1.5">
            {[1, 2].map((n) => (
              <span
                key={n}
                className={cn("h-1.5 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-border")}
              />
            ))}
          </div>
          <p className="text-sm font-medium text-muted-foreground">
            {t("step", { step, total: 2 })}
          </p>
        </div>
        <h1
          ref={heading}
          id="welcome-question"
          tabIndex={-1}
          className="font-display text-[34px] leading-10 font-semibold tracking-[-0.02em] text-balance outline-none"
        >
          {t(step === 1 ? "platformsTitle" : "startTitle")}
        </h1>
        <p className="text-lg text-muted-foreground">
          {t(step === 1 ? "platformsText" : "startText")}
        </p>
      </div>

      {step === 1 ? (
        <fieldset aria-labelledby="welcome-question" className="flex flex-col gap-2">
          {PLATFORMS.map((platform) => (
            <label
              key={platform}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] bg-muted px-4 transition-colors duration-150 has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background motion-reduce:transition-none"
            >
              <input
                type="checkbox"
                className="peer sr-only"
                checked={platforms.includes(platform)}
                onChange={() => toggle(platform)}
                onKeyDown={(e) => {
                  // Sem isto o Enter acionaria o primeiro botão de envio do formulário ("Pular").
                  if (e.key === "Enter") {
                    e.preventDefault();
                    goTo(2);
                  }
                }}
              />
              <PlatformIcon platform={platform} className="size-6" />
              <span className="text-base font-medium">{tPlatform(platform)}</span>
              <CheckIcon aria-hidden="true" className="ml-auto hidden size-5 peer-checked:block" />
            </label>
          ))}
        </fieldset>
      ) : (
        <div role="group" aria-labelledby="welcome-question" className="flex flex-col gap-2">
          {CHOICES.map((choice) => (
            <button
              key={choice}
              type="submit"
              name="start"
              value={choice}
              disabled={pending}
              className="min-h-14 rounded-[12px] bg-muted px-4 py-3 text-left transition-colors duration-150 outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60 motion-reduce:transition-none"
            >
              <span className="block text-base font-semibold">{t(`${choice}Title`)}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {t(`${choice}Text`)}
              </span>
            </button>
          ))}
        </div>
      )}

      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {t("error")}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {pending ? t("saving") : null}
      </p>

      {step === 1 ? (
        <Button key="next" type="button" size="xl" className="w-full" onClick={() => goTo(2)}>
          {t("next")}
        </Button>
      ) : (
        <Button
          key="back"
          type="button"
          variant="secondary"
          size="xl"
          className="self-start"
          onClick={() => goTo(1)}
        >
          {t("back")}
        </Button>
      )}
    </form>
  );
}
