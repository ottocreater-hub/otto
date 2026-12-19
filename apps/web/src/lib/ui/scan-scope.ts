/**
 * Escopo dos checks: uma constante só, para o painel da tela 04, a lista da execução (05) e o
 * "What Dino didn't test" do relatório (06) nunca discordarem. Quando um check da semana 2+ chegar,
 * mude `status` aqui. Os textos vivem em `scope.*` (messages/*.json): `scope.check.<id>`, `scope.inScan.<id>` etc.
 */
import type { TestCategory } from "@/lib/ui/labels";

export type ScopeCheckId = "pageLoads" | "links" | "signupLogin" | "forms" | "mobile" | "usability";

export type ScopeCheck = {
  id: ScopeCheckId;
  /** Chave técnica do check (`categoria/nome`), a mesma que o worker usa. */
  key: string;
  category: TestCategory;
  status: "available" | "coming_soon";
};

export const SCOPE_CHECKS: readonly ScopeCheck[] = [
  { id: "pageLoads", key: "navigation/initial_load", category: "navigation", status: "available" },
  { id: "links", key: "navigation/links", category: "navigation", status: "coming_soon" },
  { id: "signupLogin", key: "auth/signup_login", category: "auth", status: "coming_soon" },
  { id: "forms", key: "form/forms", category: "form", status: "coming_soon" },
  { id: "mobile", key: "responsive/mobile", category: "responsive", status: "coming_soon" },
  { id: "usability", key: "ux/usability", category: "ux", status: "coming_soon" },
];

/** Linhas do painel "What Dino will do" (spec 04 §3): `scope.inScan.<id>`. */
export const SCOPE_IN_SCAN = ["openPage", "record", "collect", "screenshot"] as const;

/** `scope.comingSoon.<id>` */
export const SCOPE_COMING_SOON = ["links", "forms", "layouts"] as const;

/** `scope.never.<id>` */
export const SCOPE_NEVER = ["payments", "delete", "login"] as const;

/** `scope.footnote.<id>` */
export const SCOPE_FOOTNOTES = ["dinobot", "retention"] as const;
