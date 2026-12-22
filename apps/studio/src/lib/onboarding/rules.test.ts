import { describe, expect, it } from "vitest";
import {
  checklistState,
  exampleCards,
  firstSteps,
  readPrefs,
  resolveToday,
  shouldShowWelcome,
  START_CHOICES,
  START_DESTINATION,
} from "./rules";
import { isProtectedPath } from "@/lib/auth/paths";

const fresh = readPrefs({});
const onboarded = readPrefs({ onboarded_at: "2026-12-22T10:00:00.000Z" });

describe("readPrefs", () => {
  it("lê o que foi gravado, sem repetir redes e na ordem escolhida", () => {
    expect(
      readPrefs({
        locale: "pt-BR",
        onboarded_at: "2026-12-22T10:00:00.000Z",
        platforms: ["youtube", "tiktok", "youtube"],
        checklist_dismissed_at: "2026-12-23T10:00:00+00:00",
      }),
    ).toEqual({
      onboardedAt: "2026-12-22T10:00:00.000Z",
      platforms: ["youtube", "tiktok"],
      checklistDismissedAt: "2026-12-23T10:00:00+00:00",
    });
  });

  it.each([undefined, null, 3, "x", [], {}])("metadata %j vira o estado vazio", (metadata) => {
    expect(readPrefs(metadata)).toEqual({
      onboardedAt: null,
      platforms: [],
      checklistDismissedAt: null,
    });
  });

  it("campo adulterado é ignorado sem derrubar os outros", () => {
    expect(
      readPrefs({
        onboarded_at: true,
        platforms: ["myspace", 7, "x"],
        checklist_dismissed_at: "ontem",
      }),
    ).toEqual({ onboardedAt: null, platforms: ["x"], checklistDismissedAt: null });
    expect(readPrefs({ platforms: "tiktok" }).platforms).toEqual([]);
  });
});

describe("quem vê as boas-vindas", () => {
  it("só conta sem cartões e sem onboarding concluído", () => {
    expect(shouldShowWelcome(fresh, 0)).toBe(true);
    expect(shouldShowWelcome(fresh, 1)).toBe(false);
    expect(shouldShowWelcome(onboarded, 0)).toBe(false);
  });

  it("contagem desconhecida não mostra", () => {
    expect(shouldShowWelcome(fresh, null)).toBe(false);
  });

  it("a rota exige sessão e nenhuma escolha leva de volta para ela", () => {
    expect(isProtectedPath("/welcome")).toBe(true);
    for (const choice of START_CHOICES) {
      expect(START_DESTINATION[choice]).not.toContain("/welcome");
    }
  });
});

describe("primeiros passos", () => {
  const card = { scheduled_date: null, record_date: null };

  it("marca cada item pelos dados", () => {
    expect(firstSteps([], false).map((s) => s.done)).toEqual([false, false, false]);
    expect(firstSteps([card], false).map((s) => s.done)).toEqual([true, false, false]);
    expect(firstSteps([{ ...card, record_date: "2026-12-22" }], true).map((s) => s.done)).toEqual([
      true,
      true,
      true,
    ]);
    expect(firstSteps([{ ...card, scheduled_date: "2026-12-22" }], false)[1]?.done).toBe(true);
  });

  it("aparece para quem passou pelas boas-vindas e some ao completar ou dispensar", () => {
    const pending = firstSteps([], false);
    const all = firstSteps([{ ...card, scheduled_date: "2026-12-22" }], true);
    expect(checklistState(onboarded, pending)).toBe("visible");
    expect(checklistState(onboarded, all)).toBe("complete");
    expect(checklistState(fresh, pending)).toBe("hidden");
    expect(
      checklistState({ ...onboarded, checklistDismissedAt: "2026-12-22T11:00:00Z" }, pending),
    ).toBe("hidden");
  });
});

describe("cartões de exemplo", () => {
  const texts = [
    { title: "Exemplo 1", hook: "a" },
    { title: "Exemplo 2", hook: "b" },
    { title: "Exemplo 3", hook: "c" },
  ] as const;

  it("usa as redes escolhidas em rodízio, com datas a partir do dia da pessoa", () => {
    const rows = exampleCards(["youtube", "x"], "2026-12-30", texts, "nota");
    expect(rows.map((r) => r.platform)).toEqual(["youtube", "x", "youtube"]);
    expect(rows.map((r) => r.record_date)).toEqual(["2026-12-30", "2026-12-31", null]);
    expect(rows.map((r) => r.scheduled_date)).toEqual(["2027-01-01", "2027-01-02", "2027-01-04"]);
    expect(rows.every((r) => r.notes === "nota" && r.title.startsWith("Exemplo"))).toBe(true);
  });

  it("sem rede escolhida usa três redes", () => {
    expect(exampleCards([], "2026-12-22", texts, "n").map((r) => r.platform)).toEqual([
      "tiktok",
      "instagram",
      "youtube",
    ]);
  });

  it("o dia do navegador vale se estiver perto do dia do servidor", () => {
    const now = new Date("2026-12-22T23:30:00Z");
    expect(resolveToday("2026-12-23", now)).toBe("2026-12-23");
    expect(resolveToday("2026-12-21", now)).toBe("2026-12-21");
    expect(resolveToday("1999-01-01", now)).toBe("2026-12-22");
    expect(resolveToday("2026-13-40", now)).toBe("2026-12-22");
    expect(resolveToday(null, now)).toBe("2026-12-22");
  });
});
