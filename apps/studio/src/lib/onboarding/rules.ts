import { z } from "zod";
import { addDays, diffDays, isDateString } from "@/lib/cards/calendar";
import { isPlatform, type CardStatus, type ContentCard, type Platform } from "@/lib/cards/model";

/**
 * Regras do onboarding: funções puras. O estado mora em `user_metadata` do Auth, que o próprio
 * usuário pode alterar: é preferência de tela, NUNCA permissão. Por isso a leitura é tolerante
 * (campo inválido vira "não definido") e nada aqui decide acesso a dado.
 */

const timestamp = z.iso.datetime({ offset: true }).nullable().catch(null);

/** Só redes conhecidas, sem repetir, na ordem em que a pessoa escolheu (a primeira é a padrão). */
const platformList = z
  .array(z.unknown())
  .catch([])
  .transform((list): Platform[] => [...new Set(list.filter(isPlatform))]);

const MetadataSchema = z
  .object({
    onboarded_at: timestamp,
    platforms: platformList,
    checklist_dismissed_at: timestamp,
  })
  .catch({ onboarded_at: null, platforms: [], checklist_dismissed_at: null });

export type OnboardingPrefs = {
  onboardedAt: string | null;
  platforms: Platform[];
  checklistDismissedAt: string | null;
};

export function readPrefs(metadata: unknown): OnboardingPrefs {
  const data = MetadataSchema.parse(metadata ?? {});
  return {
    onboardedAt: data.onboarded_at,
    platforms: data.platforms,
    checklistDismissedAt: data.checklist_dismissed_at,
  };
}

/** Boas-vindas só para quem não concluiu E não tem cartão. Contagem desconhecida (`null`) não mostra. */
export function shouldShowWelcome(prefs: OnboardingPrefs, cardCount: number | null): boolean {
  return prefs.onboardedAt === null && cardCount === 0;
}

export type FirstStepId = "card" | "date" | "claude";
export type FirstStep = { id: FirstStepId; done: boolean };

/** Os três primeiros passos, marcados pelos dados reais. */
export function firstSteps(
  cards: readonly Pick<ContentCard, "scheduled_date" | "record_date">[],
  connected: boolean,
): FirstStep[] {
  return [
    { id: "card", done: cards.length > 0 },
    { id: "date", done: cards.some((c) => c.scheduled_date !== null || c.record_date !== null) },
    { id: "claude", done: connected },
  ];
}

/**
 * - `hidden`: não passou pelas boas-vindas (contas antigas) ou já dispensou;
 * - `complete`: tudo feito, some (e fica registrado como dispensada, para não voltar);
 * - `visible`: mostrar.
 */
export function checklistState(
  prefs: OnboardingPrefs,
  steps: readonly FirstStep[],
): "hidden" | "visible" | "complete" {
  if (prefs.onboardedAt === null || prefs.checklistDismissedAt !== null) return "hidden";
  return steps.every((s) => s.done) ? "complete" : "visible";
}

/** Redes usadas nos exemplos quando a pessoa não escolheu nenhuma. */
const FALLBACK_PLATFORMS: Platform[] = ["tiktok", "instagram", "youtube"];

/** Status e datas (dias a partir de hoje) de cada exemplo. O primeiro cai em "Gravar hoje". */
const EXAMPLE_PLAN: { status: CardStatus; record: number | null; publish: number }[] = [
  { status: "script", record: 0, publish: 2 },
  { status: "idea", record: 1, publish: 3 },
  { status: "idea", record: null, publish: 5 },
];

export type ExampleText = { title: string; hook: string };

/** Os três cartões de exemplo, alternando entre as redes escolhidas. `today` é o dia do navegador. */
export function exampleCards(
  platforms: readonly Platform[],
  today: string,
  texts: readonly [ExampleText, ExampleText, ExampleText],
  note: string,
) {
  const networks = platforms.length > 0 ? platforms : FALLBACK_PLATFORMS;
  return EXAMPLE_PLAN.map((plan, i) => ({
    title: (texts[i] as ExampleText).title,
    hook: (texts[i] as ExampleText).hook,
    notes: note,
    platform: networks[i % networks.length] as Platform,
    status: plan.status,
    record_date: plan.record === null ? null : addDays(today, plan.record),
    scheduled_date: addDays(today, plan.publish),
  }));
}

/**
 * "Hoje" vem do navegador (o fuso é dele). Nenhum fuso fica a mais de 2 dias do dia UTC do servidor:
 * fora disso (ou com valor inválido) vale o dia do servidor.
 */
export function resolveToday(fromBrowser: unknown, now: Date = new Date()): string {
  const server = now.toISOString().slice(0, 10);
  if (!isDateString(fromBrowser)) return server;
  return Math.abs(diffDays(server, fromBrowser)) <= 2 ? fromBrowser : server;
}

export const START_CHOICES = ["examples", "connect", "blank", "skip"] as const;
export type StartChoice = (typeof START_CHOICES)[number];

/** Para onde cada escolha leva. Só `/today` tem o redirecionamento para as boas-vindas. */
export const START_DESTINATION: Record<StartChoice, string> = {
  examples: "/board",
  connect: "/connect",
  blank: "/board?card=new",
  skip: "/today",
};
