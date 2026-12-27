import { describe, expect, it } from "vitest";
import { requeue } from "./requeue";

type Fields = { script: string; hook: string; status: string };
const saved: Fields = { script: "antigo", hook: "gancho", status: "idea" };

describe("requeue: a gravação falhou", () => {
  it("o que ainda está na tela volta para a fila, e a base volta ao que o servidor tem", () => {
    const draft = { ...saved, script: "novo" };
    expect(requeue<Fields>({ script: "novo" }, {}, draft, saved)).toEqual({
      again: { script: "novo" },
      base: { script: "antigo" },
    });
  });

  it("a pessoa já escreveu por cima: vale o mais novo, que está na fila", () => {
    const draft = { ...saved, script: "novo 2" };
    expect(requeue<Fields>({ script: "novo" }, { script: "novo 2" }, draft, saved)).toEqual({
      again: {},
      base: { script: "antigo" },
    });
  });

  it("uma gravação mais nova já saiu da fila: a que falhou não passa por cima dela", () => {
    const draft = { ...saved, script: "novo 2" };
    expect(requeue<Fields>({ script: "novo" }, {}, draft, saved)).toEqual({ again: {}, base: {} });
  });
});
