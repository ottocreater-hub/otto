import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import ptBR from "../../../messages/pt-BR.json";
import { WHATS_NEW, type Entry } from "./entries";

const entries: readonly Entry[] = WHATS_NEW;

describe("lista de novidades", () => {
  it("ids únicos e datas da mais antiga para a mais nova", () => {
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    const dates = entries.map((entry) => Date.parse(entry.date));
    expect(dates.every(Number.isFinite)).toBe(true);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
  });

  it.each(Object.entries({ en, es, "pt-BR": ptBR }))("textos completos em %s", (_, messages) => {
    const texts = messages.studio.whatsNew.entries as Record<
      string,
      Record<string, Record<string, string>>
    >;
    for (const entry of entries) {
      for (const item of entry.items) {
        const copy = texts[entry.id]?.[item.key];
        expect(copy?.title, `${entry.id}.${item.key}`).toBeTruthy();
        expect(copy?.text).toBeTruthy();
        expect(Boolean(copy?.action)).toBe(Boolean(item.href));
        expect(Boolean(copy?.more)).toBe(Boolean(item.more));
      }
    }
  });
});
