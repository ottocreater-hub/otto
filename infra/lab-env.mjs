// Gera `infra/.env` (ignorado pelo git) para o laboratório:
//   BROWSER_WS_PATH      32 bytes aleatórios
//   SUPABASE_SECRET_KEY  a secret key do Supabase LOCAL (`supabase status -o env`), só para o orchestrator do laboratório
// `node infra/lab-env.mjs`          cria o arquivo (modo 0600) ou completa o que faltar
// `node infra/lab-env.mjs --remove` apaga o arquivo
// Nunca imprime valores. Sem o Supabase local ligado, só o BROWSER_WS_PATH é gravado (e avisa).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, ".env");

function localSecretKey() {
  try {
    const out = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "env"], {
      cwd: join(here, ".."),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const values = new Map();
    for (const line of out.split("\n")) {
      const match = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
      if (match) values.set(match[1], match[2]);
    }
    return values.get("SECRET_KEY") || values.get("SERVICE_ROLE_KEY") || null;
  } catch {
    return null;
  }
}

if (process.argv.includes("--remove")) {
  rmSync(target, { force: true });
  console.log("infra/.env removido");
} else {
  const existing = existsSync(target) ? readFileSync(target, "utf8") : "";
  const has = (name) => new RegExp(`^${name}=.+`, "m").test(existing);
  const added = [];
  if (!existsSync(target)) writeFileSync(target, "", { mode: 0o600 });
  chmodSync(target, 0o600);
  const needsNewline = existing !== "" && !existing.endsWith("\n");
  let out = needsNewline ? "\n" : "";
  if (!has("BROWSER_WS_PATH")) {
    out += `BROWSER_WS_PATH=${randomBytes(32).toString("hex")}\n`;
    added.push("BROWSER_WS_PATH");
  }
  if (!has("SUPABASE_SECRET_KEY")) {
    const key = localSecretKey();
    if (key) {
      out += `SUPABASE_SECRET_KEY=${key}\n`;
      added.push("SUPABASE_SECRET_KEY");
    } else {
      console.warn(
        "aviso: Supabase local indisponível; SUPABASE_SECRET_KEY não gravada (só o orchestrator do lab precisa)",
      );
    }
  }
  if (out.trim() !== "") appendFileSync(target, out);
  console.log(
    added.length > 0
      ? `infra/.env atualizado: ${added.join(", ")}`
      : "infra/.env já completo (mantido)",
  );
}
