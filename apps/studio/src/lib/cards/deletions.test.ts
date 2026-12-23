import { describe, expect, it } from "vitest";
import {
  addDeleted,
  dropDeleted,
  isGoneHere,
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
  });

  it("avisa no endereço de um cartão que não existe", () => {
    expect(warn("x", ["a", "b"])).toBe(true);
  });

  it("avisa quando o cartão aberto foi apagado em outro lugar", () => {
    expect(warn("a", ["a"])).toBe(false);
    expect(warn("a", [], addDeleted(none, "b"))).toBe(true);
  });

  it("fecha em silêncio o endereço de um cartão que esta aba já apagou", () => {
    const gone = (current: string | null, ids: string[]) =>
      isGoneHere({ current, cards: ids.map((id) => ({ id })), deletedHere: addDeleted(none, "a") });
    expect(gone("a", ["b"])).toBe(true);
    // Exclusão ainda em andamento: o cartão continua na lista e aberto.
    expect(gone("a", ["a", "b"])).toBe(false);
    expect(gone("b", ["b"])).toBe(false);
    expect(gone("x", ["b"])).toBe(false);
    expect(gone(null, [])).toBe(false);
  });

  it("uma exclusão que falhou não esconde o aviso depois", () => {
    expect(warn("a", [], dropDeleted(addDeleted(none, "a"), "a"))).toBe(true);
  });

  it("não avisa sem cartão na URL, em cartão novo ou antes de a lista carregar", () => {
    expect(warn(null, [])).toBe(false);
    expect(warn("new", [])).toBe(false);
    expect(warn("a", [], none, false)).toBe(false);
  });
});
