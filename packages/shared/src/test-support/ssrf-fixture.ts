/**
 * Leitor da fixture da matriz Q1 (docs/planos/fixtures/ssrf-unit.json), usado só pelos testes.
 * Casos com status `pending` são pulados; `active` e `proposed` rodam.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type FixtureGroup = "url" | "ip" | "dns" | "redactUrl" | "redactText" | "redactEvidence";

export interface FixtureCase {
  id: string;
  title: string;
  status?: "active" | "proposed" | "pending";
  input?: unknown;
  options?: Record<string, unknown>;
  [key: string]: unknown;
}

const FIXTURE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../docs/planos/fixtures/ssrf-unit.json",
);

const fixture = JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as {
  groups: Record<FixtureGroup, FixtureCase[]>;
};

/**
 * Lista fechada do que a fixture pode usar. Um caso com chave, `gen`, `status` ou `options` que ninguém
 * implementou NÃO pode passar em silêncio sem testar nada: o leitor falha na carga, com o ID do caso.
 * Ao criar um recurso novo na fixture, implemente no teste E acrescente aqui.
 */
const COMMON_KEYS = ["id", "group", "title", "basis", "notes", "status", "options"];
const ALLOWED_TOP_KEYS: Record<FixtureGroup, string[]> = {
  url: [...COMMON_KEYS, "input", "ok", "href", "reason"],
  ip: [...COMMON_KEYS, "input", "allowed", "ipv", "block"],
  dns: [...COMMON_KEYS, "host", "resolver", "expect"],
  redactUrl: [...COMMON_KEYS, "input", "expect"],
  redactText: [...COMMON_KEYS, "input", "expect"],
  redactEvidence: [...COMMON_KEYS, "input", "expect"],
};
const ALLOWED_EXPECT_KEYS: Partial<Record<FixtureGroup, string[]>> = {
  dns: ["ok", "addresses", "reason", "maxElapsedMs", "maxResolverCallsPerFamily"],
  redactUrl: ["equals", "notContains", "contains", "notThrows", "maxElapsedMs"],
  redactText: [
    "equals",
    "notContains",
    "contains",
    "notThrows",
    "maxElapsedMs",
    "maxLength",
    "maxResultLength",
    "idempotent",
  ],
  redactEvidence: [
    "equals",
    "notThrows",
    "maxElapsedMs",
    "inputUnchanged",
    "notSameReference",
    "notContainsInJson",
    "maxDepth",
    "objectPrototypeClean",
    "jsonStringifiable",
    "typeofAt",
  ],
};
const ALLOWED_OPTION_KEYS = ["allowHttp", "timeoutMs", "maxLength", "freezeInput"];
const ALLOWED_STATUS = ["active", "proposed", "pending"];
/** `gen` em forma de texto, só na evidência (o resto usa o objeto { prefix, repeat, times, suffix }). */
export const EVIDENCE_GENERATORS = ["deep", "circular", "jsonParse", "bigint", "wrap"];
const STRING_GEN_KEYS = ["prefix", "repeat", "times", "suffix"];

function unknownKeys(obj: object, allowed: string[]): string[] {
  return Object.keys(obj).filter((key) => !allowed.includes(key));
}

function validateCase(group: FixtureGroup, c: FixtureCase): void {
  const problems: string[] = [];
  const top = unknownKeys(c, ALLOWED_TOP_KEYS[group]);
  if (top.length) problems.push(`chave desconhecida no caso: ${top.join(", ")}`);
  if (c.status !== undefined && !ALLOWED_STATUS.includes(c.status))
    problems.push(`status desconhecido: ${String(c.status)}`);
  if (c.options) {
    const opts = unknownKeys(c.options, ALLOWED_OPTION_KEYS);
    if (opts.length) problems.push(`options desconhecida: ${opts.join(", ")}`);
  }
  const allowedExpect = ALLOWED_EXPECT_KEYS[group];
  const expectObj = (c as { expect?: object }).expect;
  if (allowedExpect && expectObj) {
    const keys = unknownKeys(expectObj, allowedExpect);
    if (keys.length)
      problems.push(`chave de expect desconhecida (ninguém a checa): ${keys.join(", ")}`);
  }
  const input = c.input as { gen?: unknown } | null | undefined;
  if (input && typeof input === "object" && "gen" in input) {
    if (typeof input.gen === "string") {
      if (group !== "redactEvidence" || !EVIDENCE_GENERATORS.includes(input.gen))
        problems.push(`gen desconhecido: ${input.gen}`);
    } else if (input.gen && typeof input.gen === "object") {
      const keys = unknownKeys(input.gen, STRING_GEN_KEYS);
      if (keys.length) problems.push(`chave desconhecida em gen: ${keys.join(", ")}`);
    } else {
      problems.push("gen inválido");
    }
  }
  if (problems.length) throw new Error(`Fixture ${c.id}: ${problems.join("; ")}`);
}

for (const group of Object.keys(ALLOWED_TOP_KEYS) as FixtureGroup[]) {
  for (const c of fixture.groups[group]) validateCase(group, c);
}

export function runnableCases(group: FixtureGroup): FixtureCase[] {
  return fixture.groups[group].filter((c) => c.status !== "pending");
}

export function pendingCases(group: FixtureGroup): FixtureCase[] {
  return fixture.groups[group].filter((c) => c.status === "pending");
}

/** Entradas patológicas vêm como `{ gen: { prefix, repeat, times, suffix } }`. */
export function materialize(input: unknown): unknown {
  if (typeof input === "object" && input !== null && "gen" in input) {
    const gen = (input as { gen: unknown }).gen;
    if (typeof gen === "object" && gen !== null) {
      const {
        prefix = "",
        repeat = "",
        times = 0,
        suffix = "",
      } = gen as Record<string, string | number>;
      return String(prefix) + String(repeat).repeat(Number(times)) + String(suffix);
    }
  }
  return input;
}

export function caseLabel(c: FixtureCase): string {
  return `${c.id} ${c.title}${c.status === "proposed" ? " [proposed]" : ""}`;
}
