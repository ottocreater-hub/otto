#!/usr/bin/env node
/**
 * Plataforma de criadores: validação ao vivo (plano docs/planos/criadores.md; roteiro em docs/planos/criadores-roteiro-qa.md).
 * Roteiro da QA: NÃO roda no `pnpm test` (não termina em .test.*). Rode da raiz do repositório:
 *
 *   PHASE=db  node apps/studio/tests/e2e/criadores.e2e.mjs                      # RLS, grants e funções mcp_* pelo PostgREST (como navegador e conector)
 *   PHASE=api WEB_URL=http://localhost:3000 node apps/studio/tests/e2e/criadores.e2e.mjs   # /api/mcp/* (precisa do studio no ar)
 *   PHASE=mcp WEB_URL=http://localhost:3000 node apps/studio/tests/e2e/criadores.e2e.mjs   # apps/mcp/dist/dino-mcp.mjs por stdio, contra a API real
 *   PHASE=clean node apps/studio/tests/e2e/criadores.e2e.mjs                    # apaga só o que o roteiro criou (prefixo qa.criadores.)
 *
 * Usa só `@example.test` com o prefixo `qa.criadores.`; nunca db:reset. Nunca imprime chave, token nem cookie.
 * Linhas "INFO" são observações (o plano não fixa o comportamento), não falhas. Sai com 1 se algum teste falhar.
 */
import { execFileSync, execSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PHASE = process.env.PHASE ?? "db";
const WEB = process.env.WEB_URL ?? "http://localhost:3000";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_dino";
const KEEP = process.env.KEEP === "1";
const RUN = Date.now().toString(36);
const PASSWORD = "QaCriadores!2026xyz";
const PREFIX = "qa.criadores.";
const HERE = dirname(fileURLToPath(import.meta.url));
const MCP_BIN = process.env.MCP_BIN ?? resolve(HERE, "../../../mcp/dist/dino-mcp.mjs");

const results = [];
function check(id, name, ok, detail = "") {
  results.push({ id, ok });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${id}  ${name}${ok ? "" : `  -> ${detail}`}`);
}
const info = (id, name, detail = "") => console.log(`INFO    ${id}  ${name}  ${detail}`);
const TOKEN_RE = /dino_[0-9a-f]{64}/;

/* ------------------------------------------------------------------ banco e usuários */
const status = JSON.parse(
  execSync("pnpm exec supabase status -o json 2>/dev/null", { encoding: "utf8" }).replace(
    /^[^{]*/,
    "",
  ),
);
const API = status.API_URL;
function sql(query) {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-c", query],
    {
      encoding: "utf8",
    },
  ).trim();
}
const sqlLit = (s) => `'${String(s).replace(/'/g, "''")}'`;
async function adminCreateUser(email) {
  const res = await fetch(`${API}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: status.SECRET_KEY,
      Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  });
  if (!res.ok) throw new Error(`criar usuário falhou: ${res.status}`);
  return (await res.json()).id;
}
async function adminDeleteUser(id) {
  await fetch(`${API}/auth/v1/admin/users/${id}`, {
    method: "DELETE",
    headers: { apikey: status.SECRET_KEY, Authorization: `Bearer ${status.SERVICE_ROLE_KEY}` },
  });
}
async function login(email) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login falhou: ${res.status}`);
  const s = await res.json();
  return { jwt: s.access_token, session: s };
}
/** Cookie de sessão do @supabase/ssr (`sb-<ref>-auth-token`), para testar o cookie contra /api/mcp. Nunca impresso. */
function sessionCookie(session) {
  const ref = new URL(API).hostname.split(".")[0];
  const name = `sb-${ref}-auth-token`;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  if (value.length <= 3180) return `${name}=${value}`;
  return value
    .match(/.{1,3180}/g)
    .map((p, i) => `${name}.${i}=${p}`)
    .join("; ");
}
/** PostgREST. `jwt` = usuário logado; sem `jwt` = anon (só a chave publishable). */
async function rest(path, { method = "GET", jwt, body, headers = {} } = {}) {
  const h = { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json", ...headers };
  if (jwt) h.Authorization = `Bearer ${jwt}`;
  const res = await fetch(`${API}/rest/v1/${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* corpo não é JSON */
  }
  return { status: res.status, json, text };
}
const rpc = (name, body, jwt) => rest(`rpc/${name}`, { method: "POST", jwt, body });
const errCode = (r) => r.json?.code ?? null;
const denied = (r) => r.status === 401 || r.status === 403 || errCode(r) === "42501";

const emails = []; // criados nesta rodada
async function newUser(tag) {
  const email = `${PREFIX}${tag}-${RUN}@example.test`;
  const id = await adminCreateUser(email);
  emails.push(email);
  const { jwt, session } = await login(email);
  return { email, id, jwt, session };
}
const userCards = (uid) =>
  Number(sql(`select count(*) from public.content_cards where user_id = '${uid}'`));

async function mkToken(u, name = "qa") {
  const r = await rpc("create_api_token", { p_name: name }, u.jwt);
  return { ...r, token: r.json?.token, id: r.json?.id };
}
const mcp = (fn, args, tok) => rpc(fn, { p_token: tok, ...args }, undefined);

async function cleanAll() {
  const ids = sql(`select id from auth.users where email like '${PREFIX}%@example.test'`)
    .split("\n")
    .filter(Boolean);
  for (const id of ids) await adminDeleteUser(id);
  const left = sql(
    `select (select count(*) from auth.users where email like '${PREFIX}%') + (select count(*) from public.content_cards c where not exists (select 1 from auth.users u where u.id = c.user_id))`,
  );
  console.log(`limpeza: ${ids.length} usuário(s) apagado(s); restos: ${left}`);
}

/* ------------------------------------------------------------------ fase DB */
async function phaseDb() {
  const A = await newUser("a");
  const B = await newUser("b");

  // ---- tokens
  const ta = await mkToken(A, "demo");
  check(
    "CR-S05a",
    "create_api_token devolve token dino_+64 hex e prefixo de 13",
    ta.status === 200 &&
      /^dino_[0-9a-f]{64}$/.test(ta.token ?? "") &&
      ta.json?.prefix === ta.token?.slice(0, 13),
    `status ${ta.status}`,
  );
  check(
    "CR-S05b",
    "no banco só há sha256 (32 bytes), nunca o token em claro",
    sql(
      `select count(*) from public.api_tokens where token_hash = sha256(convert_to(${sqlLit(ta.token)}, 'UTF8')) and octet_length(token_hash) = 32`,
    ) === "1" &&
      sql(
        `select count(*) from public.api_tokens where prefix = ${sqlLit(ta.token)} or name = ${sqlLit(ta.token)}`,
      ) === "0",
  );
  const anonTok = await rpc("create_api_token", { p_name: "x" });
  check(
    "CR-S03a",
    "anon não cria token",
    denied(anonTok) || anonTok.status >= 400,
    `status ${anonTok.status}`,
  );
  const badName = await rpc("create_api_token", { p_name: "   " }, A.jwt);
  check(
    "CR-D03a",
    "nome de token vazio é recusado",
    badName.status >= 400,
    `status ${badName.status}`,
  );
  const longName = await rpc("create_api_token", { p_name: "n".repeat(61) }, A.jwt);
  check(
    "CR-D03b",
    "nome de token com 61 caracteres é recusado",
    longName.status >= 400,
    `status ${longName.status}`,
  );

  const list = await rest("api_tokens?select=id,name,prefix,created_at,last_used_at,revoked_at", {
    jwt: A.jwt,
  });
  check(
    "CR-S05c",
    "navegador lê as colunas permitidas de api_tokens (só as dele)",
    list.status === 200 && list.json.length === 1,
  );
  const hashRead = await rest("api_tokens?select=token_hash", { jwt: A.jwt });
  check(
    "CR-S05d",
    "token_hash ilegível para authenticated",
    denied(hashRead) && !hashRead.text.includes("\\x"),
    `status ${hashRead.status}`,
  );
  const star = await rest("api_tokens?select=*", { jwt: A.jwt });
  check(
    "CR-S05e",
    "select=* em api_tokens não vaza o hash",
    !/token_hash|\\x[0-9a-f]{8}/.test(star.text),
    star.text.slice(0, 80),
  );
  const listB = await rest("api_tokens?select=id", { jwt: B.jwt });
  check("CR-S01a", "B não vê os tokens de A", listB.status === 200 && listB.json.length === 0);
  const anonList = await rest("api_tokens?select=id");
  check(
    "CR-S03b",
    "anon não lê api_tokens",
    denied(anonList) || (anonList.status === 200 && anonList.json.length === 0),
    `status ${anonList.status}`,
  );
  const insTok = await rest("api_tokens", {
    method: "POST",
    jwt: A.jwt,
    body: { name: "x", token_hash: "\\x" + "00".repeat(32), prefix: "dino_00000000" },
  });
  check(
    "CR-S05f",
    "inserir token direto na tabela é negado",
    denied(insTok),
    `status ${insTok.status}`,
  );
  const updTok = await rest(`api_tokens?id=eq.${ta.id}`, {
    method: "PATCH",
    jwt: A.jwt,
    body: { revoked_at: null, name: "y" },
  });
  check(
    "CR-S05g",
    "alterar token direto na tabela é negado",
    denied(updTok),
    `status ${updTok.status}`,
  );
  const delTok = await rest(`api_tokens?id=eq.${ta.id}`, { method: "DELETE", jwt: A.jwt });
  check(
    "CR-S05h",
    "apagar token direto na tabela é negado",
    denied(delTok),
    `status ${delTok.status}`,
  );

  // ---- token inválido (todos iguais)
  const variants = [
    "",
    " ",
    "dino_",
    `${ta.token} `,
    ` ${ta.token}`,
    ta.token.slice(0, -1),
    ta.token.toUpperCase(),
    "dino_" + "0".repeat(64),
    "x".repeat(10_000),
    ta.token + "\n",
    "Bearer " + ta.token,
    null,
  ];
  const outs = [];
  for (const v of variants) outs.push(await mcp("mcp_whoami", {}, v));
  check(
    "CR-S07a",
    "tokens ruins (vazio, truncado, maiúsculo, espaço, 10 KB, nulo, zeros...) dão todos o mesmo erro 28000",
    outs.every(
      (o) =>
        errCode(o) === "28000" &&
        o.status === outs[0].status &&
        o.json?.message === outs[0].json?.message,
    ),
    outs.map((o) => `${o.status}/${errCode(o)}`).join(" "),
  );
  const good = await mcp("mcp_whoami", {}, ta.token);
  check(
    "CR-M00",
    "mcp_whoami com token válido: ok e 0 cartões",
    good.status === 200 && good.json?.ok === true && good.json?.cards === 0,
    `status ${good.status} ${good.text.slice(0, 80)}`,
  );
  check(
    "CR-S07c",
    "o erro de token inválido não ecoa o token nem o hash",
    !outs.some((o) => o.text.includes(ta.token) || /sha256|token_hash/i.test(o.text)),
  );

  // last_used_at
  const lu = await rest("api_tokens?select=last_used_at", { jwt: A.jwt });
  check("CR-U07a", "last_used_at é preenchido depois do uso", !!lu.json?.[0]?.last_used_at);

  // ---- cartões pelo navegador (RLS)
  const insA = await rest("content_cards", {
    method: "POST",
    jwt: A.jwt,
    headers: { Prefer: "return=representation" },
    body: { title: "Cartão do A", platform: "tiktok", hook: "<script>alert(1)</script>" },
  });
  const cardA = insA.json?.[0];
  check(
    "CR-U02a",
    "navegador cria cartão: source=web, status=idea, user_id = dono",
    insA.status === 201 &&
      cardA?.source === "web" &&
      cardA?.status === "idea" &&
      cardA?.user_id === A.id,
    `status ${insA.status} ${insA.text.slice(0, 100)}`,
  );
  check(
    "CR-S10a",
    "conteúdo hostil é guardado como texto, sem alteração",
    cardA?.hook === "<script>alert(1)</script>",
  );
  const sees = await rest(`content_cards?id=eq.${cardA?.id}&select=id`, { jwt: B.jwt });
  check("CR-S01b", "B não lê o cartão de A", sees.status === 200 && sees.json.length === 0);
  const bUpd = await rest(`content_cards?id=eq.${cardA?.id}`, {
    method: "PATCH",
    jwt: B.jwt,
    headers: { Prefer: "return=representation" },
    body: { title: "hack" },
  });
  check(
    "CR-S01c",
    "B não altera o cartão de A",
    (bUpd.status === 200 && bUpd.json.length === 0) || denied(bUpd),
    `status ${bUpd.status}`,
  );
  const bDel = await rest(`content_cards?id=eq.${cardA?.id}`, {
    method: "DELETE",
    jwt: B.jwt,
    headers: { Prefer: "return=representation" },
  });
  check(
    "CR-S01d",
    "B não apaga o cartão de A",
    (bDel.status === 200 && bDel.json.length === 0) || denied(bDel),
    `status ${bDel.status}`,
  );
  check(
    "CR-S01e",
    "cartão de A segue intacto no banco",
    sql(`select title from public.content_cards where id = '${cardA?.id}'`) === "Cartão do A",
  );
  const anonCards = await rest("content_cards?select=id");
  check(
    "CR-S03c",
    "anon não lê content_cards",
    denied(anonCards) || (anonCards.status === 200 && anonCards.json.length === 0),
    `status ${anonCards.status}`,
  );
  const anonIns = await rest("content_cards", {
    method: "POST",
    body: { title: "x", platform: "x" },
  });
  check("CR-S03d", "anon não cria cartão", denied(anonIns), `status ${anonIns.status}`);
  const bInsAsA = await rest("content_cards", {
    method: "POST",
    jwt: B.jwt,
    body: { title: "x", platform: "x", user_id: A.id },
  });
  check(
    "CR-S09a",
    "B não cria cartão com user_id de A",
    denied(bInsAsA) || bInsAsA.status >= 400,
    `status ${bInsAsA.status}`,
  );
  const srcMcp = await rest("content_cards", {
    method: "POST",
    jwt: A.jwt,
    body: { title: "x", platform: "x", source: "mcp" },
  });
  check(
    "CR-S09b",
    "navegador não grava source='mcp'",
    denied(srcMcp) || srcMcp.status >= 400,
    `status ${srcMcp.status}`,
  );
  const chOwner = await rest(`content_cards?id=eq.${cardA?.id}`, {
    method: "PATCH",
    jwt: A.jwt,
    body: { user_id: B.id },
  });
  check(
    "CR-S09c",
    "A não passa o cartão para B (user_id)",
    denied(chOwner) || chOwner.status >= 400,
    `status ${chOwner.status}`,
  );
  const chSrc = await rest(`content_cards?id=eq.${cardA?.id}`, {
    method: "PATCH",
    jwt: A.jwt,
    body: { source: "mcp" },
  });
  check(
    "CR-S09d",
    "A não troca source de um cartão para mcp",
    denied(chSrc) || chSrc.status >= 400,
    `status ${chSrc.status}`,
  );
  for (const [id, body, what] of [
    ["CR-D03c", { title: "t".repeat(201), platform: "x" }, "title 201"],
    ["CR-D03d", { title: "t", platform: "twitter" }, "platform twitter"],
    ["CR-D03e", { title: "t", platform: "x", status: "done" }, "status done"],
    ["CR-D03f", { title: "   ", platform: "x" }, "title em branco"],
    ["CR-D03g", { title: "t", platform: "x", hook: "h".repeat(501) }, "hook 501"],
    ["CR-D03h", { title: "t", platform: "x", caption: "c".repeat(5001) }, "caption 5001"],
    ["CR-D03i", { title: "t", platform: "x", scheduled_date: "2026-02-31" }, "data 2026-02-31"],
  ]) {
    const r = await rest("content_cards", { method: "POST", jwt: A.jwt, body });
    check(id, `banco recusa ${what}`, r.status >= 400 && r.status < 500, `status ${r.status}`);
  }
  const big = await rest("content_cards", {
    method: "POST",
    jwt: A.jwt,
    body: { title: "t", platform: "x", script: "s".repeat(20000), notes: "n".repeat(10000) },
  });
  check(
    "CR-D03j",
    "limites exatos (script 20000, notes 10000) são aceitos",
    big.status === 201,
    `status ${big.status}`,
  );

  // ---- MCP: criar
  const d = (n) => `2026-12-${String(14 + n).padStart(2, "0")}`; // semana de seg 14 a dom 20
  const week = ["tiktok", "youtube", "instagram", "x", "tiktok", "youtube", "instagram"].map(
    (platform, i) => ({
      title: `Vídeo ${i + 1} ✨`,
      platform,
      scheduled_date: d(i),
      hook: `gancho ${i}`,
      script: `roteiro ${i}\nlinha 2`,
      caption: `legenda ${i} #dino`,
      notes: "ñ ç ã 日本語 🎬",
    }),
  );
  const before = userCards(A.id);
  const created = await mcp("mcp_create_cards", { p_cards: week }, ta.token);
  check(
    "CR-M03",
    "mcp_create_cards cria a semana (7) com source=mcp, status=idea e as datas certas",
    created.status === 200 &&
      created.json?.length === 7 &&
      created.json.every(
        (c, i) =>
          c.source === "mcp" &&
          c.status === "idea" &&
          c.scheduled_date === d(i) &&
          c.title === week[i].title &&
          c.notes === week[i].notes,
      ),
    `status ${created.status} ${created.text.slice(0, 120)}`,
  );
  check("CR-M03b", "7 cartões novos no banco, do dono do token", userCards(A.id) === before + 7);
  const cards = created.json ?? [];
  check("CR-M03c", "resposta não traz user_id", !created.text.includes(A.id));
  const min = await mcp(
    "mcp_create_cards",
    { p_cards: [{ title: "Só o mínimo", platform: "x" }] },
    ta.token,
  );
  check(
    "CR-M02",
    "criar só com title+platform: status idea, data nula, textos vazios",
    min.status === 200 &&
      min.json?.[0]?.status === "idea" &&
      min.json[0].scheduled_date === null &&
      min.json[0].hook === "",
  );

  const n0 = userCards(A.id);
  const over = Array.from({ length: 51 }, (_, i) => ({ title: `L${i}`, platform: "x" }));
  const r51 = await mcp("mcp_create_cards", { p_cards: over }, ta.token);
  check(
    "CR-S11a",
    "lote de 51 é recusado e não cria nada",
    r51.status >= 400 && errCode(r51) === "22023" && userCards(A.id) === n0,
    `status ${r51.status}/${errCode(r51)}`,
  );
  const r50 = await mcp("mcp_create_cards", { p_cards: over.slice(0, 50) }, ta.token);
  check(
    "CR-S11b",
    "lote de 50 (limite) é aceito",
    r50.status === 200 && r50.json?.length === 50,
    `status ${r50.status}`,
  );
  const n1 = userCards(A.id);
  const mixed = [...week.slice(0, 5), { title: "ruim", platform: "twitter" }, week[6]];
  const rMix = await mcp("mcp_create_cards", { p_cards: mixed }, ta.token);
  check(
    "CR-S11c",
    "lote com 1 item inválido entre 7: nada é criado (tudo ou nada)",
    rMix.status >= 400 && userCards(A.id) === n1,
    `status ${rMix.status}`,
  );
  check(
    "CR-M05a",
    "o erro aponta o campo (cards[5].platform)",
    /cards\[5\]\.platform/.test(rMix.text),
    rMix.text.slice(0, 160),
  );
  for (const [id, cards2, what] of [
    ["CR-M10a", [], "lote vazio"],
    ["CR-M10b", "x", "cards não é array"],
    ["CR-M10c", [null], "item nulo"],
    ["CR-M10d", [[]], "item é array"],
    ["CR-S09e", [{ title: "t", platform: "x", user_id: B.id }], "chave user_id no corpo"],
    ["CR-S09f", [{ title: "t", platform: "x", source: "web" }], "chave source no corpo"],
    [
      "CR-S09g",
      [{ title: "t", platform: "x", id: "00000000-0000-0000-0000-000000000000" }],
      "chave id no corpo",
    ],
    ["CR-M06a", [{ title: "t", platform: "TikTok" }], "platform maiúsculo"],
    ["CR-M06b", [{ title: "t", platform: null }], "platform nulo"],
    ["CR-M06c", [{ title: "t" }], "sem platform"],
    ["CR-M06d", [{ platform: "x" }], "sem title"],
    ["CR-M06e", [{ title: 5, platform: "x" }], "title número"],
    ["CR-M06f", [{ title: "   ", platform: "x" }], "title em branco"],
    ["CR-M05b", [{ title: "t", platform: "x", status: "done" }], "status inválido"],
    ["CR-M05c", [{ title: "t", platform: "x", scheduled_date: "2026-02-31" }], "data 2026-02-31"],
    ["CR-M05d", [{ title: "t", platform: "x", scheduled_date: "31/12/2026" }], "data 31/12/2026"],
    [
      "CR-M05e",
      [{ title: "t", platform: "x", scheduled_date: "2026-12-18T10:00:00Z" }],
      "data com hora",
    ],
    ["CR-M05f", [{ title: "t", platform: "x", scheduled_date: 20261218 }], "data número"],
    ["CR-M05g", [{ title: "t", platform: "x", scheduled_date: "2026-1-5" }], "data sem zero"],
    ["CR-S10b", [{ title: "t".repeat(201), platform: "x" }], "title 201"],
    ["CR-S10c", [{ title: "t", platform: "x", hook: "h".repeat(501) }], "hook 501"],
    ["CR-S10d", [{ title: "t", platform: "x", script: "s".repeat(20001) }], "script 20001"],
    ["CR-S10e", [{ title: "t", platform: "x", caption: "c".repeat(5001) }], "caption 5001"],
    ["CR-S10f", [{ title: "t", platform: "x", notes: "n".repeat(10001) }], "notes 10001"],
    ["CR-S10g", [{ title: "t", platform: "x", hook: { a: 1 } }], "hook objeto"],
  ]) {
    const nBefore = userCards(A.id);
    const r = await mcp("mcp_create_cards", { p_cards: cards2 }, ta.token);
    check(
      id,
      `mcp_create_cards recusa ${what} (4xx, nada criado)`,
      r.status >= 400 && r.status < 500 && userCards(A.id) === nBefore,
      `status ${r.status}/${errCode(r)}`,
    );
  }
  const okMax = await mcp(
    "mcp_create_cards",
    {
      p_cards: [
        {
          title: "t".repeat(200),
          platform: "x",
          hook: "h".repeat(500),
          script: "s".repeat(20000),
          caption: "c".repeat(5000),
          notes: "n".repeat(10000),
        },
      ],
    },
    ta.token,
  );
  check(
    "CR-S10h",
    "limites exatos pelo MCP são aceitos",
    okMax.status === 200,
    `status ${okMax.status}`,
  );
  const nul = await rpc("mcp_create_cards", {
    p_token: ta.token,
    p_cards: [{ title: "a\u0000b", platform: "x" }],
  });
  info(
    "CR-S10i",
    "título com NUL (\\u0000)",
    `status ${nul.status}/${errCode(nul)} ${nul.status >= 500 ? "(5xx: o app deve mapear para erro limpo, ver API)" : ""}`,
  );
  const hostile = await mcp(
    "mcp_create_cards",
    {
      p_cards: [
        {
          title: "<img src=x onerror=alert(1)>",
          platform: "x",
          notes: "[link](javascript:alert(1)) **b**",
        },
      ],
    },
    ta.token,
  );
  check(
    "CR-S10j",
    "conteúdo hostil via MCP é guardado literal",
    hostile.status === 200 && hostile.json?.[0]?.title === "<img src=x onerror=alert(1)>",
  );

  // ---- MCP: listar
  const all = await mcp("mcp_list_cards", { p_limit: 200 }, ta.token);
  check(
    "CR-M07a",
    "mcp_list_cards lista só os cartões de A",
    all.status === 200 &&
      all.json?.every((c) => ![B.id].includes(c.user_id)) &&
      all.json.length > 0,
  );
  const lb = await mcp("mcp_list_cards", {}, (await mkToken(B)).token);
  check(
    "CR-S02a",
    "token de B lista 0 cartões de A",
    lb.status === 200 && lb.json.length === 0,
    `len ${lb.json?.length}`,
  );
  const f1 = await mcp(
    "mcp_list_cards",
    { p_platform: "youtube", p_from: d(0), p_to: d(6) },
    ta.token,
  );
  check(
    "CR-M07b",
    "filtro platform + intervalo de datas",
    f1.status === 200 && f1.json.length === 2 && f1.json.every((c) => c.platform === "youtube"),
    `len ${f1.json?.length}`,
  );
  const f2 = await mcp("mcp_list_cards", { p_from: d(4), p_to: d(4) }, ta.token);
  check(
    "CR-M08a",
    "intervalo de 1 dia (sexta 2026-12-18) traz só o cartão da sexta",
    f2.json?.length === 1 && f2.json[0].scheduled_date === "2026-12-18",
    JSON.stringify(f2.json?.map((c) => c.scheduled_date)),
  );
  const f3 = await mcp("mcp_list_cards", { p_status: "published" }, ta.token);
  check(
    "CR-M07c",
    "filtro de status sem resultado devolve []",
    f3.status === 200 && f3.json.length === 0,
  );
  const lim = await mcp("mcp_list_cards", { p_limit: 3 }, ta.token);
  check("CR-M07d", "limit 3", lim.json?.length === 3);
  const lim0 = await mcp("mcp_list_cards", { p_limit: 0 }, ta.token);
  const lim999 = await mcp("mcp_list_cards", { p_limit: 999 }, ta.token);
  info(
    "CR-M07e",
    "limit 0 e 999 (o banco ajusta para 1..200; a API/MCP deve recusar 0 e 201)",
    `0→${lim0.json?.length} 999→${lim999.json?.length}`,
  );
  for (const [id, args] of [
    ["CR-M07f", { p_status: "done" }],
    ["CR-M07g", { p_platform: "twitter" }],
    ["CR-M07h", { p_from: "ontem" }],
  ]) {
    const r = await mcp("mcp_list_cards", args, ta.token);
    check(
      id,
      `filtro inválido ${JSON.stringify(args)} dá 4xx`,
      r.status >= 400 && r.status < 500,
      `status ${r.status}`,
    );
  }

  // ---- MCP: atualizar / mover
  const c0 = cards[0];
  const mv = await mcp(
    "mcp_update_card",
    { p_card_id: c0.id, p_patch: { status: "recording" } },
    ta.token,
  );
  check(
    "CR-U03a",
    "mover de status (recording) muda só o status e leva o cartão ao fim da coluna",
    mv.status === 200 &&
      mv.json?.status === "recording" &&
      mv.json?.title === c0.title &&
      mv.json?.scheduled_date === c0.scheduled_date &&
      mv.json?.position > c0.position,
    `status ${mv.status}`,
  );
  const rd = await mcp(
    "mcp_update_card",
    { p_card_id: c0.id, p_patch: { scheduled_date: "2026-12-18" } },
    ta.token,
  );
  check(
    "CR-U04a",
    "mover de data (sexta) muda só a data",
    rd.status === 200 &&
      rd.json?.scheduled_date === "2026-12-18" &&
      rd.json?.status === "recording",
  );
  const nl = await mcp(
    "mcp_update_card",
    { p_card_id: c0.id, p_patch: { scheduled_date: null } },
    ta.token,
  );
  check(
    "CR-M05h",
    "scheduled_date null tira do calendário",
    nl.status === 200 && nl.json?.scheduled_date === null,
  );
  const part = await mcp(
    "mcp_update_card",
    { p_card_id: c0.id, p_patch: { script: "novo roteiro" } },
    ta.token,
  );
  check(
    "CR-M04",
    "atualização parcial só muda o roteiro",
    part.json?.script === "novo roteiro" &&
      part.json?.hook === c0.hook &&
      part.json?.caption === c0.caption &&
      part.json?.status === "recording",
  );
  const clr = await mcp("mcp_update_card", { p_card_id: c0.id, p_patch: { hook: "" } }, ta.token);
  check(
    "CR-M04b",
    "gancho pode ser esvaziado com string vazia",
    clr.status === 200 && clr.json?.hook === "",
  );
  check("CR-M04c", "updated_at avança na atualização", clr.json?.updated_at > c0.updated_at);
  for (const [id, patch, what] of [
    ["CR-M05i", {}, "patch vazio"],
    ["CR-M05j", { status: "done" }, "status inválido"],
    ["CR-M05k", { scheduled_date: "2026-02-30" }, "data inválida"],
    ["CR-S09h", { user_id: B.id }, "chave user_id"],
    ["CR-S09i", { source: "web" }, "chave source"],
    ["CR-M05l", { title: "" }, "title vazio"],
    ["CR-M05m", { platform: "tik" }, "platform inválido"],
  ]) {
    const r = await mcp("mcp_update_card", { p_card_id: c0.id, p_patch: patch }, ta.token);
    check(
      id,
      `mcp_update_card recusa ${what}`,
      r.status >= 400 && r.status < 500,
      `status ${r.status}/${errCode(r)}`,
    );
  }
  const nf = await mcp(
    "mcp_update_card",
    { p_card_id: "00000000-0000-0000-0000-000000000000", p_patch: { status: "script" } },
    ta.token,
  );
  check(
    "CR-M05n",
    "id inexistente: card_not_found (P0002)",
    errCode(nf) === "P0002",
    `${nf.status}/${errCode(nf)}`,
  );
  const tb = (await mkToken(B)).token;
  const cross = await mcp("mcp_update_card", { p_card_id: c0.id, p_patch: { title: "hack" } }, tb);
  check(
    "CR-S02b",
    "token de B não altera cartão de A: card_not_found, igual a inexistente",
    errCode(cross) === "P0002" &&
      cross.json?.message === nf.json?.message &&
      sql(`select title from public.content_cards where id = '${c0.id}'`) === c0.title,
    `${cross.status}/${errCode(cross)}`,
  );
  const badId = await rpc("mcp_update_card", {
    p_token: ta.token,
    p_card_id: "nao-e-uuid",
    p_patch: { status: "script" },
  });
  check(
    "CR-S11d",
    "p_card_id que não é uuid dá 4xx",
    badId.status >= 400 && badId.status < 500,
    `status ${badId.status}`,
  );

  // o navegador enxerga o que o MCP criou e pode editar sem mudar o source
  const seen = await rest(`content_cards?user_id=eq.${A.id}&source=eq.mcp&select=id`, {
    jwt: A.jwt,
  });
  check(
    "CR-U06a",
    "A vê no navegador os cartões criados pelo MCP (source=mcp)",
    seen.status === 200 && seen.json.length >= 7,
  );
  const webEdit = await rest(`content_cards?id=eq.${c0.id}`, {
    method: "PATCH",
    jwt: A.jwt,
    headers: { Prefer: "return=representation" },
    body: { status: "editing" },
  });
  check(
    "CR-U03b",
    "navegador move o cartão do MCP de status; source continua mcp",
    webEdit.status === 200 &&
      webEdit.json?.[0]?.status === "editing" &&
      webEdit.json?.[0]?.source === "mcp",
  );
  const webDel = await rest(`content_cards?id=eq.${cards[6].id}`, {
    method: "DELETE",
    jwt: A.jwt,
    headers: { Prefer: "return=representation" },
  });
  check(
    "CR-U12a",
    "navegador apaga um cartão do MCP",
    webDel.status === 200 && webDel.json?.length === 1,
  );

  // ---- revogação
  const tr = await mkToken(A, "para revogar");
  check("CR-S04a", "token novo funciona", (await mcp("mcp_whoami", {}, tr.token)).status === 200);
  const revB = await rpc("revoke_api_token", { p_id: tr.id }, B.jwt);
  check(
    "CR-S08a",
    "B não revoga o token de A (devolve false)",
    revB.status === 200 && revB.json === false,
  );
  check(
    "CR-S08b",
    "o token de A segue válido depois da tentativa de B",
    (await mcp("mcp_whoami", {}, tr.token)).status === 200,
  );
  const revAnon = await rpc("revoke_api_token", { p_id: tr.id });
  check(
    "CR-S03e",
    "anon não revoga token",
    denied(revAnon) || revAnon.status >= 400,
    `status ${revAnon.status}`,
  );
  const revA = await rpc("revoke_api_token", { p_id: tr.id }, A.jwt);
  check("CR-S04b", "A revoga o próprio token (true)", revA.status === 200 && revA.json === true);
  const after = await mcp("mcp_whoami", {}, tr.token);
  check(
    "CR-S04c",
    "o token revogado falha na chamada seguinte com 28000 (igual a token ruim)",
    errCode(after) === "28000" && after.json?.message === outs[0].json?.message,
    `${after.status}/${errCode(after)}`,
  );
  for (const [fn, args] of [
    ["mcp_list_cards", {}],
    ["mcp_create_cards", { p_cards: [{ title: "x", platform: "x" }] }],
    ["mcp_update_card", { p_card_id: c0.id, p_patch: { status: "idea" } }],
  ]) {
    const r = await mcp(fn, args, tr.token);
    check(
      `CR-S04d-${fn}`,
      `${fn} com token revogado: 28000`,
      errCode(r) === "28000",
      `${r.status}/${errCode(r)}`,
    );
  }
  const revTwice = await rpc("revoke_api_token", { p_id: tr.id }, A.jwt);
  check("CR-S04e", "revogar de novo devolve false", revTwice.json === false);
  const lst = await rest(`api_tokens?id=eq.${tr.id}&select=revoked_at`, { jwt: A.jwt });
  check("CR-U07b", "token revogado continua na lista com revoked_at", !!lst.json?.[0]?.revoked_at);

  // ---- limite de 10 tokens ativos
  const C = await newUser("c");
  const toks = [];
  for (let i = 0; i < 10; i++) toks.push(await mkToken(C, `t${i}`));
  const t11 = await mkToken(C, "t11");
  check(
    "CR-S11e",
    "10 tokens ativos ok; o 11º é recusado (P0001)",
    toks.every((t) => t.status === 200) && t11.status >= 400 && errCode(t11) === "P0001",
    `status ${t11.status}/${errCode(t11)}`,
  );
  await rpc("revoke_api_token", { p_id: toks[0].id }, C.jwt);
  check(
    "CR-S11f",
    "depois de revogar um, dá para criar outro",
    (await mkToken(C, "t12")).status === 200,
  );
  const uniq = new Set(toks.map((t) => t.token));
  check("CR-S05i", "tokens são únicos", uniq.size === 10);

  // ---- limite por hora (300 pelo MCP)
  const R = await newUser("rate");
  const tR = (await mkToken(R)).token;
  let okBatches = 0;
  for (let i = 0; i < 6; i++) {
    const r = await mcp(
      "mcp_create_cards",
      { p_cards: Array.from({ length: 50 }, (_, j) => ({ title: `r${i}-${j}`, platform: "x" })) },
      tR,
    );
    if (r.status === 200) okBatches++;
  }
  const r301 = await mcp("mcp_create_cards", { p_cards: [{ title: "301", platform: "x" }] }, tR);
  check(
    "CR-S11g",
    "300 cartões/hora pelo MCP: 6 lotes de 50 passam; o 301º é recusado (rate_limited, P0001)",
    okBatches === 6 &&
      r301.status >= 400 &&
      errCode(r301) === "P0001" &&
      /rate_limited/.test(r301.text),
    `lotes ${okBatches}; ${r301.status}/${errCode(r301)} ${r301.text.slice(0, 60)}`,
  );
  const webOk = await rest("content_cards", {
    method: "POST",
    jwt: R.jwt,
    body: { title: "pelo navegador", platform: "x" },
  });
  check(
    "CR-S11h",
    "o limite do MCP não bloqueia o navegador",
    webOk.status === 201,
    `status ${webOk.status}`,
  );

  // ---- teto de 2000 cartões por usuário
  const rows = Array.from({ length: 2000 - userCards(R.id) }, (_, i) => ({
    title: `c${i}`,
    platform: "x",
  }));
  const fill = await rest("content_cards", { method: "POST", jwt: R.jwt, body: rows });
  check(
    "CR-S11i",
    "chegar a 2000 cartões é permitido",
    fill.status === 201 && userCards(R.id) === 2000,
    `status ${fill.status} total ${userCards(R.id)}`,
  );
  const over2000 = await rest("content_cards", {
    method: "POST",
    jwt: R.jwt,
    body: { title: "2001", platform: "x" },
  });
  check(
    "CR-S11j",
    "o 2001º cartão é recusado (P0001 card_limit_reached)",
    over2000.status >= 400 && /card_limit_reached/.test(over2000.text),
    `status ${over2000.status} ${over2000.text.slice(0, 80)}`,
  );

  // ---- usuário apagado
  const tA2 = (await mkToken(A, "vai sumir")).token;
  const idsA = userCards(A.id);
  await adminDeleteUser(A.id);
  const gone = await mcp("mcp_whoami", {}, tA2);
  check(
    "CR-S13a",
    "token de usuário apagado: 28000",
    errCode(gone) === "28000",
    `${gone.status}/${errCode(gone)}`,
  );
  check(
    "CR-D05",
    "apagar usuário apaga cartões e tokens dele; os de B ficam",
    userCards(A.id) === 0 &&
      sql(`select count(*) from public.api_tokens where user_id = '${A.id}'`) === "0" &&
      Number(sql(`select count(*) from public.api_tokens where user_id = '${B.id}'`)) >= 1 &&
      idsA > 0,
  );

  // ---- estrutura
  check(
    "CR-D01",
    "RLS ligada nas duas tabelas e sem política para anon",
    sql(
      `select count(*) from pg_class where oid in ('public.content_cards'::regclass,'public.api_tokens'::regclass) and relrowsecurity`,
    ) === "2" &&
      sql(
        `select count(*) from pg_policies where schemaname='public' and tablename in ('content_cards','api_tokens') and ('anon' = any(roles) or 'public' = any(roles))`,
      ) === "0",
  );
  check(
    "CR-D02a",
    "funções internas (mcp_auth, mcp_parse_card...) não são executáveis por anon/authenticated",
    sql(
      `select count(*) from (values ('mcp_auth(text)'),('mcp_card_json(public.content_cards)'),('mcp_text_field(jsonb,text,int,text,text)'),('mcp_parse_card(jsonb,text,boolean)'),('enforce_card_limit()')) f(n) where has_function_privilege('anon','public.'||n,'execute') or has_function_privilege('authenticated','public.'||n,'execute')`,
    ) === "0",
  );
  check(
    "CR-D02b",
    "create_api_token e revoke_api_token só para authenticated",
    sql(
      `select count(*) from (values ('create_api_token(text)'),('revoke_api_token(uuid)')) f(n) where has_function_privilege('anon','public.'||n,'execute')`,
    ) === "0",
  );
  const scanner = sql(
    `select count(*) from information_schema.tables where table_schema='public' and table_name in ('projects','scans','scan_usage','waitlist','beta_allowlist')`,
  );
  check(
    "CR-D04",
    "tabelas do scanner continuam presentes (migration só aditiva)",
    Number(scanner) >= 4,
    `encontradas ${scanner}`,
  );
}

/* ------------------------------------------------------------------ fase API */
async function phaseApi() {
  const A = await newUser("a");
  const B = await newUser("b");
  const ta = (await mkToken(A)).token;
  const tb = (await mkToken(B)).token;
  const call = async (path, { method = "GET", token, body, raw, headers = {}, cookie } = {}) => {
    const h = { ...headers };
    if (token !== undefined) h.authorization = `Bearer ${token}`;
    if (cookie) h.cookie = cookie;
    if (body !== undefined || raw !== undefined) h["content-type"] = "application/json";
    let res;
    try {
      res = await fetch(`${WEB}/api/mcp${path}`, {
        method,
        headers: h,
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
        redirect: "manual",
      });
    } catch (e) {
      return {
        status: 0,
        text: "",
        json: null,
        headers: new Headers(),
        clientError: String(e.message).slice(0, 80),
      };
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* não é JSON */
    }
    return { status: res.status, text, json, headers: res.headers };
  };
  const errOk = (r, status, code) =>
    r.status === status && r.json?.error?.code === code && typeof r.json.error.message === "string";

  // autenticação
  const who = await call("/whoami", { token: ta });
  check(
    "CR-API-01",
    "GET /whoami com token: 200, ok, cards, today YYYY-MM-DD",
    who.status === 200 &&
      who.json?.ok === true &&
      typeof who.json.cards === "number" &&
      /^\d{4}-\d{2}-\d{2}$/.test(who.json.today ?? ""),
    `${who.status} ${who.text.slice(0, 100)}`,
  );
  const todayLocal = new Date().toLocaleDateString("sv-SE");
  check(
    "CR-M08b",
    "today é a data local do Mac",
    who.json?.today === todayLocal,
    `${who.json?.today} x ${todayLocal}`,
  );
  check(
    "CR-API-02",
    "Cache-Control no-store e nenhum Access-Control-*",
    /no-store/i.test(who.headers.get("cache-control") ?? "") &&
      ![...who.headers.keys()].some((k) => k.startsWith("access-control-")),
  );
  const pre = await call("/whoami", {
    method: "OPTIONS",
    headers: { origin: "http://evil.example.test", "access-control-request-method": "GET" },
  });
  check(
    "CR-API-03",
    "pré-voo CORS (OPTIONS) não libera origem",
    !pre.headers.get("access-control-allow-origin"),
    `${pre.status}`,
  );
  const noTok = await call("/whoami");
  check(
    "CR-S07b",
    "sem Authorization: 401 invalid_token",
    errOk(noTok, 401, "invalid_token"),
    `${noTok.status} ${noTok.text.slice(0, 80)}`,
  );
  const msgs = [];
  for (const t of [
    "",
    "dino_",
    ta.slice(0, -1),
    ta.toUpperCase(),
    "x".repeat(10_000),
    "dino_" + "0".repeat(64),
  ]) {
    // (espaço no fim não entra: o fetch apara o valor do cabeçalho)
    const r = await call("/whoami", { token: t });
    msgs.push(`${r.status}/${r.json?.error?.code}/${r.json?.error?.message}`);
  }
  check(
    "CR-S07d",
    "tokens ruins (vazio, curto, maiúsculo, 10 KB, zeros) dão a mesma resposta 401",
    new Set(msgs).size === 1 && msgs[0].startsWith("401/invalid_token"),
    msgs.join(" | "),
  );
  const basic = await call("/whoami", {
    headers: { authorization: `Basic ${Buffer.from(ta).toString("base64")}` },
  });
  check("CR-S07e", "esquema Basic em vez de Bearer: 401", basic.status === 401);
  const ck = await call("/whoami", { cookie: sessionCookie(A.session) });
  check("CR-S07f", "só o cookie de sessão (sem Bearer): 401", ck.status === 401, `${ck.status}`);
  const ckAndBad = await call("/whoami", {
    cookie: sessionCookie(A.session),
    token: "dino_" + "1".repeat(64),
  });
  check(
    "CR-S07g",
    "cookie válido + Bearer ruim: 401 (o cookie nunca autentica)",
    ckAndBad.status === 401,
  );
  const jwtAsTok = await call("/whoami", { token: A.jwt });
  check("CR-S07h", "JWT de sessão como Bearer: 401", jwtAsTok.status === 401);

  // criar
  const mk = await call("/cards", {
    method: "POST",
    token: ta,
    body: { title: "Via API", platform: "youtube", scheduled_date: "2026-12-18" },
  });
  check(
    "CR-API-04",
    "POST /cards: 200 { card } com source=mcp, status=idea",
    mk.status === 200 &&
      mk.json?.card?.source === "mcp" &&
      mk.json.card.status === "idea" &&
      mk.json.card.scheduled_date === "2026-12-18",
    `${mk.status} ${mk.text.slice(0, 120)}`,
  );
  check(
    "CR-API-05",
    "o card da API não traz user_id",
    mk.json?.card && !("user_id" in mk.json.card),
  );
  const cid = mk.json?.card?.id;
  const week = Array.from({ length: 7 }, (_, i) => ({
    title: `Vídeo ${i + 1}`,
    platform: ["tiktok", "youtube", "instagram", "x"][i % 4],
    scheduled_date: `2026-12-${14 + i}`,
    hook: "g",
    script: "r",
    caption: "l",
    notes: "n",
  }));
  const bulk = await call("/cards/bulk", { method: "POST", token: ta, body: { cards: week } });
  check(
    "CR-M03d",
    "POST /cards/bulk com 7: 200 e 7 cartões",
    bulk.status === 200 && bulk.json?.cards?.length === 7,
    `${bulk.status} ${bulk.text.slice(0, 120)}`,
  );
  const n0 = Number(sql(`select count(*) from public.content_cards where user_id='${A.id}'`));
  const b51 = await call("/cards/bulk", {
    method: "POST",
    token: ta,
    body: { cards: Array.from({ length: 51 }, (_, i) => ({ title: `x${i}`, platform: "x" })) },
  });
  check(
    "CR-S11k",
    "bulk com 51: 400 invalid_card, nada criado",
    b51.status === 400 &&
      b51.json?.error?.code === "invalid_card" &&
      Number(sql(`select count(*) from public.content_cards where user_id='${A.id}'`)) === n0,
    `${b51.status} ${b51.text.slice(0, 100)}`,
  );
  const bBad = await call("/cards/bulk", {
    method: "POST",
    token: ta,
    body: { cards: [week[0], { title: "x", platform: "twitter" }] },
  });
  check(
    "CR-S11l",
    "bulk com item inválido: 400 com field, nada criado",
    bBad.status === 400 &&
      /cards\[1\]\.platform/.test(bBad.json?.error?.field ?? "") &&
      Number(sql(`select count(*) from public.content_cards where user_id='${A.id}'`)) === n0,
    `${bBad.status} ${bBad.text.slice(0, 120)}`,
  );
  for (const [id, body, what] of [
    ["CR-API-06", { title: "x" }, "sem platform"],
    ["CR-API-07", { title: "x", platform: "x", extra: 1 }, "chave desconhecida"],
    ["CR-S09j", { title: "x", platform: "x", user_id: B.id }, "user_id"],
    ["CR-S09k", { title: "x", platform: "x", source: "web" }, "source"],
    ["CR-M05o", { title: "x", platform: "x", scheduled_date: "2026-02-31" }, "data inválida"],
    ["CR-S10k", { title: "t".repeat(201), platform: "x" }, "title 201"],
    ["CR-S10l", { title: "t", platform: "x", script: "s".repeat(20001) }, "script 20001"],
  ]) {
    const r = await call("/cards", { method: "POST", token: ta, body });
    check(
      id,
      `POST /cards recusa ${what} (400 invalid_card)`,
      r.status === 400 && r.json?.error?.code === "invalid_card",
      `${r.status} ${r.text.slice(0, 100)}`,
    );
  }
  const jsonBad = await call("/cards", { method: "POST", token: ta, raw: "{não é json" });
  check(
    "CR-API-08",
    "JSON inválido: 400",
    jsonBad.status === 400 && !!jsonBad.json?.error?.code,
    `${jsonBad.status} ${jsonBad.text.slice(0, 100)}`,
  );
  const arr = await call("/cards", { method: "POST", token: ta, raw: "[]" });
  check("CR-API-09", "corpo que não é objeto: 400", arr.status === 400, `${arr.status}`);
  const bigBody = await call("/cards", {
    method: "POST",
    token: ta,
    raw: JSON.stringify({ title: "x", platform: "x", notes: "n".repeat(1_200_000) }),
  });
  check(
    "CR-S10m",
    "corpo > 1 MB recusado (4xx) sem criar",
    bigBody.status >= 400 && bigBody.status < 500 && bigBody.status !== 401,
    `${bigBody.status}`,
  );
  const nul = await call("/cards", {
    method: "POST",
    token: ta,
    raw: '{"title":"a\\u0000b","platform":"x"}',
  });
  check(
    "CR-S10n",
    "NUL (\\u0000) no título: resposta limpa 4xx (sem 503 nem mensagem do banco)",
    nul.status >= 400 && nul.status < 500 && !/postgres|unsupported Unicode/i.test(nul.text),
    `${nul.status} ${nul.text.slice(0, 100)}`,
  );
  const noBody = await call("/cards", { method: "POST", token: ta });
  check("CR-API-10", "POST sem corpo: 400", noBody.status === 400, `${noBody.status}`);

  // listar
  const ls = await call("/cards?limit=200", { token: ta });
  check(
    "CR-M07i",
    "GET /cards: { cards } com os cartões do dono",
    ls.status === 200 &&
      ls.json?.cards?.length >= 8 &&
      ls.json.cards.every((c) => !("user_id" in c)),
    `${ls.status}`,
  );
  const lf = await call("/cards?platform=youtube&from=2026-12-14&to=2026-12-20", { token: ta });
  check(
    "CR-M07j",
    "filtros platform/from/to",
    lf.status === 200 &&
      lf.json.cards.every(
        (c) =>
          c.platform === "youtube" &&
          c.scheduled_date >= "2026-12-14" &&
          c.scheduled_date <= "2026-12-20",
      ),
  );
  for (const [id, q] of [
    ["CR-M07k", "status=done"],
    ["CR-M07l", "platform=twitter"],
    ["CR-M07m", "from=amanha"],
    ["CR-M07n", "limit=0"],
    ["CR-M07o", "limit=201"],
    ["CR-M07p", "limit=abc"],
  ]) {
    const r = await call(`/cards?${q}`, { token: ta });
    check(
      id,
      `GET /cards?${q}: 400 invalid_filter`,
      r.status === 400 && /invalid_filter|invalid_card/.test(r.json?.error?.code ?? ""),
      `${r.status} ${r.text.slice(0, 100)}`,
    );
  }

  // atualizar / mover
  const up = await call(`/cards/${cid}`, {
    method: "PATCH",
    token: ta,
    body: { status: "recording" },
  });
  check(
    "CR-U03c",
    "PATCH /cards/{id} move de status",
    up.status === 200 && up.json?.card?.status === "recording",
    `${up.status} ${up.text.slice(0, 100)}`,
  );
  const up2 = await call(`/cards/${cid}`, {
    method: "PATCH",
    token: ta,
    body: { scheduled_date: null },
  });
  check(
    "CR-M05p",
    "scheduled_date null no PATCH",
    up2.status === 200 && up2.json?.card?.scheduled_date === null,
  );
  for (const [id, body, what] of [
    ["CR-M05q", {}, "patch vazio"],
    ["CR-M05r", { status: "done" }, "status inválido"],
    ["CR-S09l", { user_id: B.id }, "user_id"],
  ]) {
    const r = await call(`/cards/${cid}`, { method: "PATCH", token: ta, body });
    check(
      id,
      `PATCH recusa ${what} (400)`,
      r.status === 400,
      `${r.status} ${r.text.slice(0, 100)}`,
    );
  }
  const nf = await call("/cards/00000000-0000-0000-0000-000000000000", {
    method: "PATCH",
    token: ta,
    body: { status: "script" },
  });
  check(
    "CR-M05s",
    "id inexistente: 404 card_not_found",
    errOk(nf, 404, "card_not_found"),
    `${nf.status} ${nf.text.slice(0, 80)}`,
  );
  const ni = await call("/cards/nao-e-uuid", {
    method: "PATCH",
    token: ta,
    body: { status: "script" },
  });
  check("CR-API-11", "id que não é UUID: 404", ni.status === 404, `${ni.status}`);
  const cross = await call(`/cards/${cid}`, {
    method: "PATCH",
    token: tb,
    body: { title: "hack" },
  });
  check(
    "CR-S02c",
    "token de B em cartão de A: 404 card_not_found (igual ao inexistente)",
    errOk(cross, 404, "card_not_found") &&
      cross.json.error.message === nf.json?.error?.message &&
      sql(`select title from public.content_cards where id='${cid}'`) === "Via API",
    `${cross.status} ${cross.text.slice(0, 80)}`,
  );
  const lb = await call("/cards", { token: tb });
  check(
    "CR-S02d",
    "token de B lista 0 cartões de A",
    lb.status === 200 && lb.json.cards.length === 0,
  );
  const noAuthPatch = await call(`/cards/${cid}`, { method: "PATCH", body: { status: "script" } });
  check("CR-S07i", "PATCH sem token: 401", noAuthPatch.status === 401);
  const wrongMethod = await call("/cards", { method: "DELETE", token: ta });
  check(
    "CR-API-12",
    "DELETE /cards não existe (404/405), nada apagado",
    [404, 405].includes(wrongMethod.status) &&
      Number(sql(`select count(*) from public.content_cards where user_id='${A.id}'`)) > 0,
    `${wrongMethod.status}`,
  );

  // revogação
  const tr = await mkToken(A, "api revogar");
  check(
    "CR-S04f",
    "token novo autentica na API",
    (await call("/whoami", { token: tr.token })).status === 200,
  );
  await rpc("revoke_api_token", { p_id: tr.id }, A.jwt);
  const rv = await call("/whoami", { token: tr.token });
  check(
    "CR-S04g",
    "revogado: 401 invalid_token na chamada seguinte, mesma mensagem de token ruim",
    rv.status === 401 &&
      rv.json?.error?.code === "invalid_token" &&
      rv.json.error.message === noTok.json?.error?.message,
    `${rv.status} ${rv.text.slice(0, 80)}`,
  );
  for (const [p, m, b] of [
    ["/cards", "GET"],
    ["/cards", "POST", { title: "x", platform: "x" }],
    ["/cards/bulk", "POST", { cards: [{ title: "x", platform: "x" }] }],
    [`/cards/${cid}`, "PATCH", { status: "idea" }],
  ]) {
    const r = await call(p, { method: m, token: tr.token, body: b });
    check(
      `CR-S04h-${m}${p.replace(/[^a-z]/g, "")}`,
      `${m} ${p.replace(cid, "{id}")} com token revogado: 401`,
      r.status === 401,
      `${r.status}`,
    );
  }
  // segredos e vazamentos nas respostas
  const everything = [who, mk, bulk, ls, up, nf, noTok].map((r) => r.text).join("\n");
  check(
    "CR-S06a",
    "respostas da API não contêm token nem chaves do Supabase",
    !everything.includes(ta) && !/sb_secret|service_role|eyJhbGci/.test(everything),
  );
  const errs = await call("/whoami", { token: ta + "z" });
  check("CR-S06b", "erro de token ruim não ecoa o token", !errs.text.includes(ta));
  const notFoundRoute = await call("/nao-existe", { token: ta });
  check(
    "CR-API-13",
    "rota desconhecida: 404 sem stack trace",
    notFoundRoute.status === 404 && !/at .*\.(ts|js):\d+/.test(notFoundRoute.text),
  );

  const ex = await call("/whoami", { token: ta });
  info(
    "CR-API-14",
    "rate limit de requisições na API",
    `não fixado no plano; 20 chamadas seguidas → ${(await Promise.all(Array.from({ length: 20 }, () => call("/whoami", { token: ta })))).map((r) => r.status).filter((s, i, a) => a.indexOf(s) === i)} (${ex.status})`,
  );
}

/* ------------------------------------------------------------------ fase MCP (stdio contra a API real) */
async function phaseMcp() {
  if (!existsSync(MCP_BIN)) {
    check(
      "CR-MCP-00",
      "servidor MCP compilado existe (apps/mcp/dist/dino-mcp.mjs)",
      false,
      `ausente: ${MCP_BIN} (rode o build do apps/mcp)`,
    );
    return;
  }
  const A = await newUser("a");
  const B = await newUser("b");
  const ta = (await mkToken(A)).token;
  const tb = (await mkToken(B)).token;

  /** Cliente JSON-RPC mínimo por stdio. */
  function client(token, extraEnv = {}, { api = WEB } = {}) {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, DINO_API_URL: api, ...extraEnv };
    if (token !== null) env.DINO_TOKEN = token;
    const p = spawn(process.execPath, [MCP_BIN], { env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const waiters = new Map();
    const nonJson = [];
    p.stdout.on("data", (d) => {
      out += d;
      let i;
      while ((i = out.indexOf("\n")) >= 0) {
        const line = out.slice(0, i).trim();
        out = out.slice(i + 1);
        if (!line) continue;
        try {
          const m = JSON.parse(line);
          waiters.get(m.id)?.(m);
        } catch {
          nonJson.push(line.slice(0, 80));
        }
      }
    });
    p.stderr.on("data", (d) => (err += d));
    let id = 0;
    const send = (method, params) =>
      new Promise((res, rej) => {
        const myId = ++id;
        const t = setTimeout(() => rej(new Error(`timeout ${method}`)), 20_000);
        waiters.set(myId, (m) => {
          clearTimeout(t);
          res(m);
        });
        p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: myId, method, params }) + "\n");
      });
    const notify = (method, params) =>
      p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
    return {
      p,
      send,
      notify,
      nonJson,
      get stderr() {
        return err;
      },
      async init() {
        const r = await send("initialize", {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "qa", version: "0" },
        });
        notify("notifications/initialized");
        return r;
      },
      async tool(name, args) {
        const r = await send("tools/call", { name, arguments: args });
        const text = r.result?.content?.map((c) => c.text).join("") ?? "";
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          /* texto livre */
        }
        return { raw: r, isError: r.result?.isError === true || !!r.error, text, json };
      },
      close() {
        p.kill();
      },
    };
  }

  const c = client(ta);
  const init = await c.init();
  check(
    "CR-M10e",
    "initialize responde com serverInfo e capability tools",
    !!init.result?.serverInfo && !!init.result?.capabilities?.tools,
    JSON.stringify(init).slice(0, 120),
  );
  const tl = await c.send("tools/list", {});
  const names = (tl.result?.tools ?? []).map((t) => t.name).sort();
  check(
    "CR-M01a",
    "tools/list: list_cards, create_card, create_cards, update_card, move_card",
    JSON.stringify(names) ===
      JSON.stringify(["create_card", "create_cards", "list_cards", "move_card", "update_card"]),
    names.join(","),
  );
  const desc = JSON.stringify(tl.result?.tools ?? []);
  check(
    "CR-M01b",
    "descrições citam as redes, os status, YYYY-MM-DD e o limite de 50",
    ["tiktok", "youtube", "instagram", "idea", "recording", "published", "YYYY-MM-DD", "50"].every(
      (w) => desc.includes(w),
    ),
    "faltam termos",
  );
  check("CR-M01c", "descrições pedem o conteúdo no idioma do usuário", /language/i.test(desc));
  check(
    "CR-M01d",
    "toda ferramenta tem inputSchema de objeto",
    (tl.result?.tools ?? []).every((t) => t.inputSchema?.type === "object"),
  );
  const cc = (tl.result?.tools ?? []).find((t) => t.name === "create_cards");
  info(
    "CR-M01e",
    "schema de create_cards",
    JSON.stringify(cc?.inputSchema?.properties?.cards ?? {}).slice(0, 160),
  );
  const ping = await c.send("ping", {});
  check("CR-M10f", "ping responde", !!ping.result && !ping.error);
  const unk = await c.send("metodo/inexistente", {});
  check(
    "CR-M10g",
    "método desconhecido: erro JSON-RPC, servidor vivo",
    !!unk.error && (await c.send("ping", {})).result !== undefined,
  );
  c.p.stdin.write("{isto não é json\n");
  await new Promise((r) => setTimeout(r, 300));
  check(
    "CR-M10h",
    "JSON malformado não derruba o servidor",
    c.p.exitCode === null && (await c.send("ping", {})).result !== undefined,
  );

  // a semana
  const monday = "2026-12-14";
  const week = Array.from({ length: 7 }, (_, i) => ({
    title: `Vídeo ${i + 1}`,
    platform: ["tiktok", "youtube", "instagram", "x"][i % 4],
    scheduled_date: `2026-12-${14 + i}`,
    hook: `gancho ${i + 1}`,
    script: "roteiro",
    caption: "legenda #dino",
    notes: "ñ ç ã 🎬",
  }));
  const cr = await c.tool("create_cards", { cards: week });
  check(
    "CR-MAIN-1",
    "create_cards (a semana, 7) pelo MCP cria 7 cartões source=mcp no banco",
    !cr.isError &&
      Number(
        sql(
          `select count(*) from public.content_cards where user_id='${A.id}' and source='mcp' and scheduled_date between '${monday}' and '2026-12-20'`,
        ),
      ) === 7,
    `${cr.text.slice(0, 160)}`,
  );
  const lc = await c.tool("list_cards", { from: monday, to: "2026-12-20" });
  check(
    "CR-MAIN-2",
    "list_cards devolve os 7 e a data de hoje (today)",
    !lc.isError && /today/.test(lc.text) && lc.text.includes("Vídeo 7"),
    lc.text.slice(0, 160),
  );
  check(
    "CR-M08c",
    "today na resposta do list_cards bate com a data local",
    lc.text.includes(new Date().toLocaleDateString("sv-SE")),
    lc.text.slice(0, 120),
  );
  const idFor = (title) =>
    sql(`select id from public.content_cards where user_id='${A.id}' and title='${title}'`);
  const x = idFor("Vídeo 1");
  const mvS = await c.tool("move_card", { id: x, status: "recording" });
  check(
    "CR-MAIN-3",
    "move_card status → recording",
    !mvS.isError && sql(`select status from public.content_cards where id='${x}'`) === "recording",
    mvS.text.slice(0, 120),
  );
  const y = idFor("Vídeo 2");
  const mvD = await c.tool("move_card", { id: y, scheduled_date: "2026-12-18" });
  check(
    "CR-MAIN-4",
    "move_card data → sexta 2026-12-18",
    !mvD.isError &&
      sql(`select scheduled_date from public.content_cards where id='${y}'`) === "2026-12-18",
    mvD.text.slice(0, 120),
  );
  const mvNone = await c.tool("move_card", { id: y });
  check(
    "CR-M05t",
    "move_card sem status nem data: erro legível",
    mvNone.isError && mvNone.text.length > 5,
    mvNone.text.slice(0, 120),
  );
  const upd = await c.tool("update_card", { id: y, script: "roteiro novo", scheduled_date: null });
  check(
    "CR-M04d",
    "update_card muda o roteiro e tira do calendário (null)",
    !upd.isError &&
      sql(
        `select script || '|' || coalesce(scheduled_date::text,'nulo') from public.content_cards where id='${y}'`,
      ) === "roteiro novo|nulo",
    upd.text.slice(0, 120),
  );
  const one = await c.tool("create_card", { title: "Avulso", platform: "x" });
  check(
    "CR-M02b",
    "create_card avulso",
    !one.isError &&
      sql(
        `select count(*) from public.content_cards where user_id='${A.id}' and title='Avulso' and source='mcp'`,
      ) === "1",
    one.text.slice(0, 120),
  );
  const badP = await c.tool("create_card", { title: "x", platform: "twitter" });
  check(
    "CR-M06g",
    "plataforma inválida: erro que lista os valores aceitos",
    badP.isError && /tiktok/.test(badP.text),
    badP.text.slice(0, 160),
  );
  const badD = await c.tool("create_card", {
    title: "x",
    platform: "x",
    scheduled_date: "2026-02-31",
  });
  check(
    "CR-M05u",
    "data inválida: erro legível",
    badD.isError && badD.text.length > 5,
    badD.text.slice(0, 160),
  );
  const b51 = await c.tool("create_cards", {
    cards: Array.from({ length: 51 }, (_, i) => ({ title: `m${i}`, platform: "x" })),
  });
  check(
    "CR-S11m",
    "create_cards com 51: erro e nada criado",
    b51.isError &&
      sql(
        `select count(*) from public.content_cards where user_id='${A.id}' and title like 'm%'`,
      ) === "0",
    b51.text.slice(0, 120),
  );
  const lim = await c.tool("list_cards", { limit: 0 });
  const lim2 = await c.tool("list_cards", { limit: 201 });
  check(
    "CR-M07q",
    "list_cards limit 0 e 201: erro de validação",
    lim.isError && lim2.isError,
    `${lim.isError}/${lim2.isError}`,
  );
  const cross = await c.tool("update_card", {
    id:
      sql(`select id from public.content_cards where user_id='${B.id}' limit 1`) ||
      "00000000-0000-0000-0000-000000000000",
    title: "x",
  });
  check(
    "CR-S02e",
    "id inexistente/alheio: erro 'não encontrado' legível",
    cross.isError && /not.?found|n[aã]o encontrad/i.test(cross.text),
    cross.text.slice(0, 120),
  );
  const cB = client(tb);
  await cB.init();
  const cardOfA = idFor("Vídeo 3");
  const hack = await cB.tool("update_card", { id: cardOfA, title: "hack" });
  const ls = await cB.tool("list_cards", {});
  check(
    "CR-S02f",
    "o MCP de B não altera nem lista cartão de A",
    hack.isError &&
      sql(`select title from public.content_cards where id='${cardOfA}'`) === "Vídeo 3" &&
      !ls.text.includes("Vídeo"),
    `${hack.text.slice(0, 80)} | ${ls.text.slice(0, 80)}`,
  );
  cB.close();

  // revogação ao vivo
  const trk = await mkToken(A, "mcp revogar");
  const cR = client(trk.token);
  await cR.init();
  check("CR-S04i", "token válido lista cartões", !(await cR.tool("list_cards", {})).isError);
  await rpc("revoke_api_token", { p_id: trk.id }, A.jwt);
  const dead = await cR.tool("list_cards", {});
  check(
    "CR-S04j",
    "token revogado: erro claro ao Claude na chamada seguinte (sem reiniciar o MCP)",
    dead.isError &&
      /token|revok|invalid|inv[aá]lid/i.test(dead.text) &&
      !dead.text.includes(trk.token),
    dead.text.slice(0, 160),
  );
  const deadW = await cR.tool("create_card", { title: "x", platform: "x" });
  check("CR-S04k", "token revogado também falha ao criar", deadW.isError);
  cR.close();

  // segredos em stderr/erros
  const leaks = [c.stderr, cR.stderr, cr.text, lc.text, dead.text, badP.text, hack.text].join("\n");
  check(
    "CR-S06c",
    "o token não aparece em stderr nem nas respostas de erro",
    !leaks.includes(ta) && !leaks.includes(trk.token) && !TOKEN_RE.test(leaks),
  );
  check(
    "CR-S06d",
    "stdout só tem JSON-RPC (nada solto)",
    c.nonJson.length === 0,
    c.nonJson.join(" | "),
  );
  info(
    "CR-S06e",
    "stderr do servidor (primeiras linhas, token mascarado)",
    JSON.stringify(c.stderr.slice(0, 160)),
  );
  c.close();

  // configuração
  const cNo = client(null);
  const exited = await new Promise((res) => {
    cNo.p.on("exit", (code) => res(code));
    setTimeout(() => res("vivo"), 4000);
  });
  check(
    "CR-M09a",
    "sem DINO_TOKEN: o processo termina com mensagem clara em stderr",
    exited !== "vivo" && /DINO_TOKEN/.test(cNo.stderr),
    `exit ${exited} ${cNo.stderr.slice(0, 100)}`,
  );
  cNo.close();
  const cHttp = client(ta, {}, { api: "http://192.168.0.10:3000" });
  const ex2 = await new Promise((res) => {
    cHttp.p.on("exit", (code) => res(code));
    setTimeout(() => res("vivo"), 4000);
  });
  const refused = ex2 !== "vivo" || /https|loopback|HTTP/i.test(cHttp.stderr);
  check(
    "CR-M09b",
    "DINO_API_URL http fora do loopback é recusado",
    refused,
    `exit ${ex2} ${cHttp.stderr.slice(0, 100)}`,
  );
  cHttp.close();
  const cDown = client(ta, {}, { api: "http://127.0.0.1:9" });
  await cDown.init();
  const down = await cDown.tool("list_cards", {});
  check(
    "CR-M09c",
    "API fora do ar: erro legível, sem stack trace e sem token",
    down.isError && !down.text.includes(ta) && !/\bat .*:\d+:\d+/.test(down.text),
    down.text.slice(0, 160),
  );
  cDown.close();
}

/* ------------------------------------------------------------------ execução */
function finish() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} verificações passaram.`);
  if (failed.length) console.log(`Falharam: ${failed.map((r) => r.id).join(", ")}`);
  process.exitCode = failed.length ? 1 : 0;
}

try {
  if (PHASE === "clean") await cleanAll();
  else {
    if (PHASE === "db") await phaseDb();
    else if (PHASE === "api") await phaseApi();
    else if (PHASE === "mcp") await phaseMcp();
    else throw new Error(`PHASE desconhecida: ${PHASE}`);
    finish();
  }
} catch (e) {
  console.error(
    `erro no script: ${String(e.stack ?? e)
      .replaceAll(status.SECRET_KEY, "***")
      .replaceAll(status.SERVICE_ROLE_KEY, "***")}`,
  );
  process.exitCode = 2;
} finally {
  if (PHASE !== "clean" && !KEEP) await cleanAll().catch(() => {});
  process.exit(process.exitCode ?? 0);
}
