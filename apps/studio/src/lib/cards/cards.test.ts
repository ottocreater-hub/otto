import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  cardsByDate,
  isDateString,
  isSameMonth,
  monthGrid,
  startOfWeek,
  todayLocal,
  weekDays,
} from "./calendar";
import {
  filterByPlatform,
  groupByStatus,
  isPlatform,
  isStatus,
  parsePlatforms,
  compareInColumn,
  STATUSES,
  type ContentCard,
} from "./model";

function card(over: Partial<ContentCard> = {}): ContentCard {
  return {
    id: "c1",
    title: "Vídeo",
    platform: "tiktok",
    status: "idea",
    scheduled_date: null,
    record_date: null,
    scheduled_time: null,
    version_of: null,
    series_id: null,
    series_slot: null,
    template_ref: null,
    result_url: null,
    result_views: null,
    result_likes: null,
    result_comments: null,
    result_saves: null,
    result_followers: null,
    position: 0,
    source: "web",
    created_at: "2026-12-15T10:00:00Z",
    updated_at: "2026-12-15T10:00:00Z",
    hook: "",
    script: "",
    caption: "",
    notes: "",
    ...over,
  };
}

describe("datas do calendário", () => {
  it("valida o formato e rejeita dias que não existem", () => {
    expect(isDateString("2026-12-15")).toBe(true);
    expect(isDateString("2028-02-29")).toBe(true);
    expect(isDateString("2026-02-29")).toBe(false);
    expect(isDateString("2026-13-01")).toBe(false);
    expect(isDateString("2026-1-1")).toBe(false);
    expect(isDateString(20261215)).toBe(false);
  });

  it("soma dias atravessando mês e ano", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2026-12-15", 0)).toBe("2026-12-15");
  });

  it("semana começa na segunda (padrão) ou no domingo", () => {
    expect(startOfWeek("2026-12-15")).toBe("2026-12-14"); // terça -> segunda
    expect(startOfWeek("2026-12-14")).toBe("2026-12-14");
    expect(startOfWeek("2026-12-20")).toBe("2026-12-14"); // domingo pertence à semana que termina nele
    expect(startOfWeek("2026-12-15", 0)).toBe("2026-12-13");
    expect(weekDays("2026-12-15")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });

  it("mês: grade cobre todos os dias em semanas completas", () => {
    const grid = monthGrid("2026-12-15");
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0]?.[0]).toBe("2026-11-30");
    expect(grid.at(-1)?.at(-1)).toBe("2027-01-03");
    const days = grid.flat();
    for (let d = 1; d <= 31; d++) {
      expect(days).toContain(`2026-12-${String(d).padStart(2, "0")}`);
    }
    // fevereiro de 2027 começa numa segunda e tem 28 dias: exatamente 4 semanas
    expect(monthGrid("2027-02-10")).toHaveLength(4);
  });

  it("addMonths vai e volta sem estourar o dia", () => {
    expect(addMonths("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-01");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-01");
    expect(isSameMonth("2026-12-01", "2026-12-31")).toBe(true);
    expect(isSameMonth("2026-12-31", "2027-01-01")).toBe(false);
  });

  it("todayLocal usa o dia local, não UTC", () => {
    expect(todayLocal(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
    expect(todayLocal(new Date(2027, 0, 1, 0, 1))).toBe("2027-01-01");
  });
});

describe("cartões", () => {
  it("rede e status só aceitam os valores do banco", () => {
    expect(isPlatform("tiktok")).toBe(true);
    expect(isPlatform("facebook")).toBe(false);
    expect(isStatus("editing")).toBe(true);
    expect(isStatus("done")).toBe(false);
    expect(STATUSES).toEqual(["idea", "script", "recording", "editing", "published"]);
  });

  it("filtro por rede: null mostra tudo", () => {
    const cards = [card({ id: "a", platform: "x" }), card({ id: "b", platform: "youtube" })];
    expect(filterByPlatform(cards, [])).toHaveLength(2);
    expect(filterByPlatform(cards, ["x"]).map((c) => c.id)).toEqual(["a"]);
  });

  it("quadro: todas as colunas existem, na ordem, mesmo vazias", () => {
    const grouped = groupByStatus([card({ id: "a", status: "editing" }), card({ id: "b" })]);
    expect(Object.keys(grouped)).toEqual([...STATUSES]);
    expect(grouped.editing.map((c) => c.id)).toEqual(["a"]);
    expect(grouped.published).toEqual([]);
  });

  it("calendário: agrupa por dia e ignora cartão sem data", () => {
    const byDate = cardsByDate([
      card({ id: "a", scheduled_date: "2026-12-15" }),
      card({ id: "b", scheduled_date: "2026-12-15" }),
      card({ id: "c", scheduled_date: null }),
    ]);
    expect(byDate.get("2026-12-15")?.map((c) => c.id)).toEqual(["a", "b"]);
    expect(byDate.size).toBe(1);
  });
});

describe("filtro por rede e ordem na coluna", () => {
  const base = {
    id: "1",
    user_id: "u",
    title: "t",
    platform: "tiktok",
    status: "idea",
    scheduled_date: null,
    hook: null,
    script: null,
    caption: null,
    notes: null,
    position: 1,
    source: "web",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  } as unknown as import("./model").ContentCard;

  it("parsePlatforms ignora valores inválidos e mantém a ordem canônica", () => {
    expect(parsePlatforms("youtube,tiktok,foo")).toEqual(["tiktok", "youtube"]);
    expect(parsePlatforms("")).toEqual([]);
    expect(parsePlatforms(null)).toEqual([]);
  });

  it("compareInColumn: data crescente, sem data por último, depois position", () => {
    const a = { ...base, id: "a", scheduled_date: "2026-12-20" };
    const b = { ...base, id: "b", scheduled_date: "2026-12-18" };
    const c = { ...base, id: "c", scheduled_date: null };
    const d = { ...base, id: "d", scheduled_date: "2026-12-18", position: 0 };
    expect([a, b, c, d].sort(compareInColumn).map((x) => x.id)).toEqual(["d", "b", "a", "c"]);
  });
});

describe("isCardId", () => {
  it("só aceita UUID", async () => {
    const { isCardId } = await import("./model");
    expect(isCardId("3429959b-0a35-44ed-8262-72c7fc92cd0f")).toBe(true);
    expect(isCardId("3429959B-0A35-44ED-8262-72C7FC92CD0F")).toBe(true);
    expect(isCardId("new")).toBe(false);
    expect(isCardId("../board")).toBe(false);
    expect(isCardId("3429959b-0a35-44ed-8262-72c7fc92cd0f/x")).toBe(false);
    expect(isCardId(undefined)).toBe(false);
  });
});
