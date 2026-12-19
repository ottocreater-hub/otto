#!/usr/bin/env node
/**
 * Validação de ponta a ponta dos limites de scan (B1.3 + B1.4, plano 7.9-1 e 7.10).
 * Roteiro manual-automatizado da QA: NÃO roda no `pnpm test` (não termina em .test.*).
 *
 * Pré-requisitos: stack Supabase local no ar (sem reset) e a web rodando (padrão http://localhost:3200,
 * troque com WEB_URL). Rode da raiz do repositório:  node apps/web/tests/e2e/limites-b1-3-b1-4.e2e.mjs
 *
 * O que ele faz: cria usuários `qa.lim.*@example.test`, usa a API real (/api/projects, /api/scans) e o REST do
 * Supabase com a sessão do usuário, "termina" os scans por SQL (papel do worker) e, no fim, APAGA os usuários
 * (cascata limpa projetos, scans e scan_usage). Nunca imprime chave nem token. Sai com código 1 se algo falhar.
 */
import { execFileSync, execSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

const WEB = process.env.WEB_URL ?? "http://localhost:3200";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_dino";
const PASSWORD = "QaLimites!2026";
const RUN = Date.now().toString(36);

const status = JSON.parse(
  execSync("pnpm exec supabase status -o json 2>/dev/null", { encoding: "utf8" }).replace(
    /^[^{]*/,
    "",
  ),
);
const API = status.API_URL;
const storageKey = `sb-${new URL(API).hostname.split(".")[0]}-auth-token`;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${ok ? "" : `  -> ${detail}`}`);
}

function sql(query) {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-c", query],
    {
      encoding: "utf8",
    },
  ).trim();
}

const users = [];
async function newUser(tag) {
  const email = `qa.lim.${tag}.${RUN}@example.test`;
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: status.SECRET_KEY,
      Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  });
  const created = await res.json();
  const login = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const session = await login.json();
  const cookie = `${storageKey}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  const user = { tag, id: created.id, token: session.access_token, cookie };
  users.push(user);
  return user;
}

async function api(user, method, path, body, init = {}) {
  const res = await fetch(`${WEB}${path}`, {
    method,
    headers: { cookie: user.cookie, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...init,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* sem corpo */
  }
  return { status: res.status, json, retryAfter: res.headers.get("retry-after") };
}

async function rest(user, method, path, body) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: status.PUBLISHABLE_KEY,
      Authorization: `Bearer ${user.token}`,
      "content-type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text };
}

async function newProject(user, name = "Limites") {
  const r = await api(user, "POST", "/api/projects", {
    name,
    url: "https://example.com",
    authorization: true,
  });
  if (r.status !== 201) throw new Error(`projeto não criado (${r.status})`);
  return r.json.project.id;
}

/** Cria um scan pela API e o termina como o worker faria (SQL). Devolve o status HTTP da criação. */
async function scan(user, projectId, finish) {
  const r = await api(user, "POST", "/api/scans", { project_id: projectId });
  if (r.status === 201 && finish) {
    const id = r.json.scan_id;
    if (finish.status === "failed") {
      const code = finish.code ? `'${finish.code}'` : "null";
      sql(
        `update public.scans set status='failed', error_code=${code}, finished_at=now() where id='${id}'`,
      );
    } else {
      sql(`update public.scans set status='${finish.status}', finished_at=now() where id='${id}'`);
    }
  }
  return r;
}

async function fill(user, projectId, n, finish) {
  for (let i = 0; i < n; i++) {
    const r = await scan(user, projectId, finish);
    if (r.status !== 201)
      throw new Error(`scan ${i + 1}/${n} recusado (${r.status} ${r.json?.error?.code})`);
  }
}

const COMPLETED = { status: "completed" };
const code = (r) => r.json?.error?.code;

try {
  // ---------- L1 + B1.4: limite de 10 e o delete do projeto não zera ----------
  {
    const u = await newUser("del");
    const p1 = await newProject(u, "Projeto 1");
    await fill(u, p1, 10, COMPLETED);
    const r11 = await scan(u, p1, COMPLETED);
    check(
      "L1: 11º scan (10 concluídos) → 429 daily_scan_limit",
      r11.status === 429 && code(r11) === "daily_scan_limit",
      `${r11.status} ${code(r11)}`,
    );

    const del = await rest(u, "DELETE", `projects?id=eq.${p1}`);
    check(
      "B1.4: o usuário apaga o próprio projeto pelo REST (grant existe)",
      del.status === 200 || del.status === 204,
      `${del.status}`,
    );
    check(
      "B1.4: o delete cascateou os scans, mas scan_usage manteve os 10",
      sql(`select count(*) from public.scans where user_id='${u.id}'`) === "0" &&
        sql(`select count(*) from public.scan_usage where user_id='${u.id}'`) === "10",
    );
    const p2 = await newProject(u, "Projeto 2");
    const r = await scan(u, p2, COMPLETED);
    check(
      "B1.4 REGRESSÃO: atingir o limite, apagar o projeto, criar outro → ainda daily_scan_limit",
      r.status === 429 && code(r) === "daily_scan_limit",
      `${r.status} ${code(r)}`,
    );
  }

  // ---------- L2: falhas por culpa do Dino não contam ----------
  {
    const u = await newUser("dino");
    const p = await newProject(u);
    await fill(u, p, 4, { status: "failed", code: "internal_error" });
    await fill(u, p, 3, { status: "failed", code: "timeout" });
    await fill(u, p, 3, { status: "failed", code: "worker_lost" });
    const r = await scan(u, p, COMPLETED);
    check(
      "L2: 10 scans failed por internal_error/timeout/worker_lost → o 11º passa (201)",
      r.status === 201,
      `${r.status} ${code(r)}`,
    );
  }
  for (const [tag, finish, label] of [
    [
      "blocked",
      { status: "failed", code: "target_blocked" },
      "failed target_blocked (culpa do alvo) CONTA",
    ],
    ["invalid", { status: "failed", code: "invalid_target" }, "failed invalid_target CONTA"],
    ["nocode", { status: "failed", code: null }, "failed sem error_code CONTA"],
    ["cancel", { status: "cancelled" }, "cancelled CONTA"],
  ]) {
    const u = await newUser(tag);
    const p = await newProject(u);
    await fill(u, p, 10, finish);
    const r = await scan(u, p, COMPLETED);
    check(
      `L3: 10 × ${label} → o 11º dá 429`,
      r.status === 429 && code(r) === "daily_scan_limit",
      `${r.status} ${code(r)}`,
    );
  }
  {
    const u = await newUser("mixed");
    const p = await newProject(u);
    await fill(u, p, 9, COMPLETED);
    await fill(u, p, 10, { status: "failed", code: "timeout" });
    const ok = await scan(u, p, COMPLETED);
    const blocked = await scan(u, p, COMPLETED);
    check(
      "L4: 9 contados + 10 isentos → o 20º passa (10º contado), o 21º dá 429",
      ok.status === 201 && blocked.status === 429,
      `${ok.status} / ${blocked.status}`,
    );
  }

  // ---------- L5: teto de 30 conta tudo ----------
  {
    const u = await newUser("cap");
    const p = await newProject(u);
    await fill(u, p, 29, { status: "failed", code: "timeout" });
    const r30 = await scan(u, p, { status: "failed", code: "timeout" });
    const r31 = await scan(u, p, COMPLETED);
    check(
      "L5: 29 isentos → o 30º passa; com 30 isentos o 31º dá 429 (teto)",
      r30.status === 201 && r31.status === 429 && code(r31) === "daily_scan_limit",
      `${r30.status} / ${r31.status} ${code(r31)}`,
    );
  }

  // ---------- L6: precedência daily_scan_limit × scan_already_active ----------
  {
    const u = await newUser("prec");
    const p = await newProject(u);
    await fill(u, p, 9, COMPLETED);
    await scan(u, p, null); // 10º fica ativo (queued)
    const r = await scan(u, p, COMPLETED);
    check(
      "L6: no limite com um scan ativo → daily_scan_limit (antes de scan_already_active)",
      r.status === 429 && code(r) === "daily_scan_limit",
      `${r.status} ${code(r)}`,
    );
  }
  {
    const u = await newUser("act");
    const p = await newProject(u);
    await fill(u, p, 5, COMPLETED);
    await scan(u, p, null);
    const r = await scan(u, p, COMPLETED);
    check(
      "L6b: abaixo do limite com um scan ativo → 409 scan_already_active",
      r.status === 409 && code(r) === "scan_already_active",
      `${r.status} ${code(r)}`,
    );
  }

  // ---------- L7: janela de 24 h ----------
  {
    const u = await newUser("old");
    const p = await newProject(u);
    await fill(u, p, 10, COMPLETED);
    sql(`update public.scans set created_at = now() - interval '25 hours' where user_id='${u.id}'`);
    sql(
      `update public.scan_usage set created_at = now() - interval '25 hours' where user_id='${u.id}'`,
    );
    const r = await scan(u, p, COMPLETED);
    check(
      "L7: 10 scans com mais de 24 h não contam → o novo passa (201)",
      r.status === 201,
      `${r.status} ${code(r)}`,
    );
  }

  // ---------- L8: o usuário não forja isenção nem mexe no registro ----------
  {
    const u = await newUser("forge");
    const p = await newProject(u);
    const s = await scan(u, p, null);
    const patch = await rest(u, "PATCH", `scans?id=eq.${s.json.scan_id}`, {
      status: "failed",
      error_code: "timeout",
    });
    const state = sql(
      `select status||'/'||coalesce(error_code,'-') from public.scans where id='${s.json.scan_id}'`,
    );
    check(
      "L8: authenticated não consegue marcar o próprio scan como failed/timeout (REST PATCH)",
      state === "queued/-",
      `PATCH ${patch.status}, estado=${state}`,
    );
    const read = await rest(u, "GET", "scan_usage?select=*");
    const write = await rest(u, "POST", "scan_usage", {
      scan_id: crypto.randomUUID(),
      user_id: u.id,
    });
    const upd = await rest(u, "PATCH", "scan_usage?dino_fault=eq.false", { dino_fault: true });
    const del = await rest(u, "DELETE", "scan_usage?dino_fault=eq.false");
    check(
      "L8: authenticated não lê, insere, altera nem apaga scan_usage (REST)",
      [read, write, upd, del].every(
        (x) => x.status === 401 || x.status === 403 || x.status === 404,
      ),
      JSON.stringify([read, write, upd, del].map((x) => x.status)),
    );
    check(
      "L8: nenhuma linha de scan_usage foi marcada pelo usuário",
      sql(`select count(*) from public.scan_usage where user_id='${u.id}' and dino_fault`) === "0",
    );
  }

  // ---------- L9: readJsonBody (638483f): corpo > 16 KB recusado, com e sem content-length ----------
  {
    const u = await newUser("body");
    const base = { name: "Corpo", url: "https://example.com", authorization: true };
    const big = JSON.stringify({ ...base, pad: "A".repeat(20_000) });
    const small = JSON.stringify({ ...base, pad: "A".repeat(15_000) });
    const post = (body, extra = {}) =>
      fetch(`${WEB}/api/projects`, {
        method: "POST",
        headers: { cookie: u.cookie, "content-type": "application/json" },
        body,
        ...extra,
      }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
    const rBig = await post(big);
    check(
      "L9: corpo válido de 20 KB (com content-length) → 400 invalid_request",
      rBig.status === 400 && rBig.json?.error?.code === "invalid_request",
      `${rBig.status} ${rBig.json?.error?.code}`,
    );
    const stream = new ReadableStream({
      start(c) {
        const b = new TextEncoder().encode(big);
        for (let i = 0; i < b.length; i += 4096) c.enqueue(b.slice(i, i + 4096));
        c.close();
      },
    });
    const rChunked = await post(stream, { duplex: "half" });
    check(
      "L9: o mesmo corpo em partes, SEM content-length → 400 invalid_request",
      rChunked.status === 400 && rChunked.json?.error?.code === "invalid_request",
      `${rChunked.status} ${rChunked.json?.error?.code}`,
    );
    const rSmall = await post(small);
    check(
      "L9: controle: corpo válido de ~15 KB passa (201)",
      rSmall.status === 201,
      `${rSmall.status} ${rSmall.json?.error?.code}`,
    );
  }
} catch (error) {
  check("execução do roteiro (erro inesperado)", false, String(error?.message ?? error));
} finally {
  // limpeza: apagar o usuário leva projetos, scans e scan_usage junto (cascata)
  for (const u of users) {
    await fetch(`${API}/auth/v1/admin/users/${u.id}`, {
      method: "DELETE",
      headers: { apikey: status.SECRET_KEY, Authorization: `Bearer ${status.SERVICE_ROLE_KEY}` },
    }).catch(() => {});
  }
  await sleep(300);
  if (users.length) {
    const ids = users.map((u) => `'${u.id}'`).join(",");
    const left = sql(
      `select (select count(*) from auth.users where id in (${ids})) + (select count(*) from public.scan_usage where user_id in (${ids}))`,
    );
    check(
      "limpeza: nenhum usuário nem registro de uso de teste ficou no banco",
      left === "0",
      `restaram ${left}`,
    );
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram.`);
process.exit(failed ? 1 : 0);
