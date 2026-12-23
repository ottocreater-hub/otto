import { describe, expect, it } from "vitest";
import {
  addDeleted,
  dropDeleted,
  keepDeleted,
  shouldWarnMissing,
  type DeletedHere,
} from "./deletions";

const none: DeletedHere = new Set();
const warn = (current: string | null, ids: string[], deletedHere = none, ready = true) =>
  shouldWarnMissing({ current, cards: ids.map((id) => ({ id })), ready, deletedHere });

describe("aviso de cartão que não existe", () => {
  it("fica calado quando esta aba apagou o cartão e a URL ainda não fechou", () => {
    const deleted = addDeleted(none, "a");
    expect(warn("a", ["b"], deleted)).toBe(false);
    // A limpeza por mudança de URL não pode tirar o cartão que ela ainda mostra.
    expect(warn("a", ["b"], keepDeleted(deleted, "a"))).toBe(false);
  });

  it("avisa no endereço de um cartão que não existe", () => {
    expect(warn("x", ["a", "b"])).toBe(true);
  });

  it("avisa quando o cartão aberto foi apagado em outro lugar", () => {
    expect(warn("a", ["a"])).toBe(false);
    expect(warn("a", [], addDeleted(none, "b"))).toBe(true);
  });

  it("volta a avisar se o endereço do apagado for aberto de novo", () => {
    const left = keepDeleted(addDeleted(none, "a"), null);
    expect(warn("a", [], left)).toBe(true);
  });

  it("uma exclusão que falhou não esconde o aviso depois", () => {
    expect(warn("a", [], dropDeleted(addDeleted(none, "a"), "a"))).toBe(true);
  });

  it("não avisa sem cartão na URL, em cartão novo ou antes de a lista carregar", () => {
    expect(warn(null, [])).toBe(false);
    expect(warn("new", [])).toBe(false);
    expect(warn("a", [], none, false)).toBe(false);
  });

  it("devolve o mesmo conjunto quando não há o que limpar (sem renderizar de novo à toa)", () => {
    expect(keepDeleted(none, null)).toBe(none);
    const deleted = addDeleted(none, "a");
    expect(keepDeleted(deleted, "a")).toBe(deleted);
  });
});
