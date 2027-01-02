"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Platform } from "@/lib/cards/model";
import { dismissChecklist } from "@/lib/onboarding/actions";
import type { OnboardingPrefs } from "@/lib/onboarding/rules";

type OnboardingValue = {
  prefs: OnboardingPrefs;
  /** Esconde a lista já e grava a escolha. Se gravar falhar, ela volta na próxima visita. */
  dismiss: () => void;
};

const EMPTY: OnboardingPrefs = { onboardedAt: null, platforms: [], checklistDismissedAt: null };

const OnboardingContext = createContext<OnboardingValue>({ prefs: EMPTY, dismiss: () => {} });

export function OnboardingProvider({
  account,
  initial,
  children,
}: {
  /** Id de quem está logado: a dispensa só grava se a sessão ainda for dele. */
  account: string;
  initial: OnboardingPrefs;
  children: ReactNode;
}) {
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);
  const dismiss = useCallback(() => {
    setDismissedAt(new Date().toISOString());
    void dismissChecklist(account);
  }, [account]);
  const value = useMemo(
    () => ({
      prefs: { ...initial, checklistDismissedAt: initial.checklistDismissedAt ?? dismissedAt },
      dismiss,
    }),
    [initial, dismissedAt, dismiss],
  );
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingValue {
  return useContext(OnboardingContext);
}

/** Rede padrão do cartão novo quando o navegador ainda não lembra a última usada. */
export function usePreferredPlatform(): Platform {
  return useOnboarding().prefs.platforms[0] ?? "tiktok";
}
