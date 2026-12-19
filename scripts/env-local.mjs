#!/usr/bin/env node
// Gera apps/studio/.env.local a partir do `supabase status` da stack local.
// Escreve SÓ a URL da API e a chave publishable (anon). Nunca lê nem grava a secret/service-role key
// e nunca imprime chave nenhuma: a saída diz só o caminho e os NOMES das variáveis.
//
// Uso: pnpm env:local            (não sobrescreve um .env.local existente)
//      pnpm env:local --force    (sobrescreve)
//      pnpm env:local --site-url=http://localhost:3100
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Lê só as duas chaves permitidas do texto `KEY="valor"` do `supabase status -o env`. */
export function pickPublicStatus(statusText) {
  const values = {};
  for (const line of statusText.split("\n")) {
    const match = /^([A-Z0-9_]+)="?([^"\n]*)"?\s*$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  const url = values.API_URL;
  const publishable = values.PUBLISHABLE_KEY || values.ANON_KEY;
  if (!url || !publishable) return null;
  return { url, publishable };
}

export function buildEnvLocal({ url, publishable }, siteUrl = "http://localhost:3000") {
  return [
    "# Gerado por `pnpm env:local` (stack local do Supabase). Nunca versionar. Só valores públicos.",
    `NEXT_PUBLIC_SUPABASE_URL=${url}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
    `NEXT_PUBLIC_SITE_URL=${siteUrl}`,
    "",
  ].join("\n");
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const target = join(root, "apps", "studio", ".env.local");
  const force = process.argv.includes("--force");
  const siteArg = process.argv.find((arg) => arg.startsWith("--site-url="));
  const siteUrl = siteArg ? siteArg.slice("--site-url=".length) : undefined;

  if (existsSync(target) && !force) {
    console.log(`apps/studio/.env.local já existe; nada mudou. Use --force para sobrescrever.`);
    return;
  }

  // A saída do status (com TODAS as chaves) fica só em memória: nunca vai para o terminal.
  const result = spawnSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const picked = result.status === 0 ? pickPublicStatus(result.stdout) : null;
  if (!picked) {
    console.error(
      "Não consegui ler o `supabase status`. A stack local está no ar? (pnpm exec supabase start)",
    );
    process.exit(1);
  }

  writeFileSync(target, buildEnvLocal(picked, siteUrl), { mode: 0o600 });
  console.log(
    "apps/studio/.env.local escrito com NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY e NEXT_PUBLIC_SITE_URL.",
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
