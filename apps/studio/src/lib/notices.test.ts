import { describe, expect, it } from "vitest";
import { noticeToShow } from "./notices";

const base = { update: false, checking: false, news: true, stepsPending: false, closed: null };

describe("um aviso por vez", () => {
  it("a versão nova ganha das novidades", () => {
    expect(noticeToShow({ ...base, update: true })).toBe("update");
    expect(noticeToShow(base)).toBe("whatsNew");
    expect(noticeToShow({ ...base, news: false })).toBeNull();
  });

  it("novidades esperam a primeira resposta sobre a versão e os Primeiros passos", () => {
    expect(noticeToShow({ ...base, checking: true })).toBeNull();
    expect(noticeToShow({ ...base, stepsPending: true })).toBeNull();
  });

  it("depois de fechar um, o outro só na próxima visita", () => {
    expect(noticeToShow({ ...base, closed: "update" })).toBeNull();
    expect(noticeToShow({ ...base, update: true, closed: "whatsNew" })).toBeNull();
  });
});
