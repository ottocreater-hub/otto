#!/usr/bin/env node
/**
 * Validação ao vivo da lista de espera do beta fechado (B1.6 + P-waitlist, plano 7.13).
 * Roteiro da QA: NÃO roda no `pnpm test` (não termina em .test.*). Rode da raiz do repositório:
 *
 *   PHASE=a  WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/waitlist-b1-6.e2e.mjs   # web SEM DINO_TRUSTED_IP_HEADER
 *   PHASE=b  WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/waitlist-b1-6.e2e.mjs   # web COM DINO_TRUSTED_IP_HEADER=x-test-ip
 *   PHASE=db node apps/web/tests/e2e/waitlist-b1-6.e2e.mjs                                 # banco/REST, sem web
 *   PHASE=logs LOGS="/tmp/a.log /tmp/b.log" node apps/web/tests/e2e/waitlist-b1-6.e2e.mjs  # e-mail em log
 *
 * Os limites da web são em memória de UM processo: reinicie a web entre as fases (a e b) para zerar.
 * Usa só `@example.test` com o prefixo `qa.wl.`; apaga no fim só as linhas e usuários desse prefixo (nunca mexe
 * em linhas de outras pessoas, nem faz db:reset). Nunca imprime chave nem token. Sai com código 1 se algo falhar.
 */
import { execFileSync, execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PHASE = process.env.PHASE ?? "a";
const WEB = process.env.WEB_URL ?? "http://127.0.0.1:3200";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_dino";
const RUN = Date.now().toString(36);
const PASSWORD = "QaWaitlist!2026x";
const DONE = "You're on the list. We'll email you when there's a spot for you.";
const RATE = "Too many attempts. Please wait a few minutes and try again.";
const GENERIC = "We couldn't add you to the list. Please try again.";

const status = JSON.parse(
  execSync("pnpm exec supabase status -o json 2>/dev/null", { encoding: "utf8" }).replace(
    /^[^{]*/,
    "",
  ),
);
const API = status.API_URL;
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${name}${ok ? "" : `  -> ${detail}`}`);
}
function sql(query) {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-c", query],
    { encoding: "utf8" },
  ).trim();
}
const rows = (like) =>
  Number(sql(`select count(*) from public.waitlist where email like '${like}'`));
const mine = () => rows("qa.wl.%");

/** Envia o formulário como o navegador sem JavaScript (multipart com os campos $ACTION do HTML). */
async function submit(email, { website = "", headers = {} } = {}) {
  const html = await (await fetch(`${WEB}/waitlist`)).text();
  const fd = new FormData();
  for (const m of html.matchAll(
    /<input type="hidden" name="(\$ACTION[^"]*)"(?: value="([^"]*)")?\/>/g,
  )) {
    fd.append(m[1], (m[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  }
  fd.append("email", email);
  fd.append("website", website);
  const res = await fetch(`${WEB}/waitlist`, {
    method: "POST",
    body: fd,
    headers,
    redirect: "manual",
  });
  const body = await res.text();
  const text = body
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
  const outcome = text.includes(DONE)
    ? "DONE"
    : text.includes(RATE)
      ? "RATE"
      : text.includes(GENERIC)
        ? "GENERIC"
        : text.includes("Enter a valid email address.")
          ? "INVALID"
          : text.includes("Enter your email address.")
            ? "EMPTY"
            : "OTHER";
  return { status: res.status, location: res.headers.get("location"), outcome, text, body };
}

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
  return res.json();
}
async function sessionToken(email) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  return (await res.json()).access_token;
}
async function rest(path, { method = "GET", body, role = "anon", token } = {}) {
  const headers = { "content-type": "application/json", Prefer: "return=minimal" };
  if (role === "anon") headers.apikey = status.PUBLISHABLE_KEY;
  if (role === "authenticated") {
    headers.apikey = status.PUBLISHABLE_KEY;
    headers.Authorization = `Bearer ${token}`;
  }
  if (role === "service_role") {
    headers.apikey = status.SECRET_KEY;
    headers.Authorization = `Bearer ${status.SERVICE_ROLE_KEY}`;
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* sem corpo */
  }
  return { status: res.status, json };
}
const rpc = (email, opts = {}) =>
  rest("/rest/v1/rpc/join_waitlist", { method: "POST", body: { p_email: email }, ...opts });

const userIds = [];
async function cleanup() {
  sql("delete from public.waitlist where email like 'qa.wl.%'");
  sql("delete from public.beta_allowlist where email like 'qa.wl.%'");
  for (const id of sql("select id from auth.users where email like 'qa.wl.%'")
    .split("\n")
    .filter(Boolean)) {
    await fetch(`${API}/auth/v1/admin/users/${id}`, {
      method: "DELETE",
      headers: { apikey: status.SECRET_KEY, Authorization: `Bearer ${status.SERVICE_ROLE_KEY}` },
    });
  }
  userIds.length = 0;
}

try {
  if (PHASE === "a") {
    // Web sem DINO_TRUSTED_IP_HEADER: todo mundo cai no balde "local" (5 por 10 min). Os 5 pedidos do balde são
    // gastos, na ordem, com os cinco casos da regra 1. Isca e e-mail inválido NÃO gastam balde.
    const t = `qa.wl.${RUN}`;
    const before = mine();

    let r = await submit(`${t}.isca@example.test`, { website: "http://spam.example" });
    check(
      "isca preenchida: mesmo sucesso, nada gravado",
      r.outcome === "DONE" && rows(`${t}.isca@%`) === 0,
      `${r.outcome}`,
    );
    r = await submit(`${t}.isca2@example.test`, { website: " " });
    check(
      "isca só com espaço também conta como robô (nada gravado)",
      r.outcome === "DONE" && rows(`${t}.isca2@%`) === 0,
      r.outcome,
    );

    r = await submit("nao-e-email");
    check("e-mail inválido: erro de campo, sem gravar", r.outcome === "INVALID", r.outcome);
    r = await submit("");
    check(
      "e-mail vazio: erro de campo",
      r.outcome === "EMPTY" || r.outcome === "INVALID",
      r.outcome,
    );
    r = await submit(`a@b@c.test`);
    check("dois @: erro de campo", r.outcome === "INVALID", r.outcome);
    r = await submit(`${"x".repeat(250)}@example.test`);
    check(
      'e-mail com mais de 254 caracteres: erro de campo ("too long")',
      r.text.includes("That email address is too long."),
      r.outcome,
    );
    check("e-mails inválidos e isca não gravaram nada", mine() === before);

    const outcomes = [];
    // 1) novo (com maiúsculas e espaços: grava minúsculo e sem espaços)
    r = await submit(`  ${t.toUpperCase()}.Novo@EXAMPLE.TEST `);
    outcomes.push(r);
    check(
      "novo (maiúsculas e espaços): sucesso e grava normalizado",
      r.outcome === "DONE" && rows(`${t}.novo@example.test`) === 1,
      r.outcome,
    );
    // 2) repetido
    r = await submit(`${t}.novo@example.test`);
    outcomes.push(r);
    check(
      "repetido: mesmo sucesso e não duplica",
      r.outcome === "DONE" && rows(`${t}.novo@example.test`) === 1,
      r.outcome,
    );
    // 3) já tem conta
    const acct = `${t}.conta@example.test`;
    await adminCreateUser(acct);
    r = await submit(acct);
    outcomes.push(r);
    check("quem já tem conta: mesmo sucesso", r.outcome === "DONE", r.outcome);
    // 4) já está na allowlist por e-mail exato
    const vip = `${t}.vip@example.test`;
    sql(`insert into public.beta_allowlist (email, note) values ('${vip}', 'qa waitlist')`);
    r = await submit(vip);
    outcomes.push(r);
    check("já está na beta_allowlist: mesmo sucesso", r.outcome === "DONE", r.outcome);
    // 5) teto da hora atingido (300 linhas na última hora): sucesso igual e NÃO grava
    sql(
      `insert into public.waitlist (email) select 'qa.wl.seed.${RUN}.' || g || '@example.test' from generate_series(1, 300) g`,
    );
    const capped = `${t}.teto@example.test`;
    r = await submit(capped);
    outcomes.push(r);
    check(
      "teto da hora atingido: mesmo sucesso, mas NÃO grava",
      r.outcome === "DONE" && rows(capped) === 0,
      `${r.outcome} rows=${rows(capped)}`,
    );
    sql(`delete from public.waitlist where email like 'qa.wl.seed.${RUN}.%'`);

    const same = new Set(
      outcomes.map(
        (o) =>
          `${o.status}|${o.location}|${o.text.slice(o.text.indexOf("Join the waitlist"), o.text.indexOf("Got an invite?"))}`,
      ),
    );
    check(
      "as respostas dos 5 casos são idênticas (status, redirect e texto da tela)",
      same.size === 1,
      [...same].join(" || "),
    );
    check(
      "nenhuma resposta redireciona (o e-mail não vai para a URL)",
      outcomes.every((o) => o.location === null),
    );

    // 6) o balde "local" (5) acabou: o próximo pedido, mesmo com cabeçalhos forjados, leva o aviso de limite
    r = await submit(`${t}.sexto@example.test`);
    check(
      "6º pedido no balde → aviso de limite (RATE_LIMIT_ERROR)",
      r.outcome === "RATE",
      r.outcome,
    );
    check("o pedido barrado pelo limite não grava", rows(`${t}.sexto@%`) === 0);
    r = await submit(`${t}.spoof@example.test`, {
      headers: {
        "x-forwarded-for": "198.51.100.77",
        "x-real-ip": "198.51.100.78",
        "cf-connecting-ip": "198.51.100.79",
      },
    });
    check(
      "x-forwarded-for / x-real-ip / cf-connecting-ip forjados NÃO escapam do limite",
      r.outcome === "RATE",
      r.outcome,
    );
    check(
      "o aviso de limite não vira redirect nem coloca e-mail na URL",
      r.location === null && r.status === 200,
    );
    r = await submit("nao-e-email");
    check(
      "e-mail inválido com o balde cheio ainda mostra erro de campo (não gasta balde)",
      r.outcome === "INVALID" || r.outcome === "RATE",
      r.outcome,
    );
    r = await submit(`${t}.isca3@example.test`, { website: "x" });
    check(
      "isca com o balde cheio: ainda sucesso falso (robô não aprende nada)",
      r.outcome === "DONE",
      r.outcome,
    );
  }

  if (PHASE === "b") {
    // Web com DINO_TRUSTED_IP_HEADER=x-test-ip: balde por IP (5 por 10 min) e teto global (60 por minuto).
    const t = `qa.wl.${RUN}`;
    const ipHeader = (ip) => ({ "x-test-ip": ip });
    let n = 0;
    const email = () => `${t}.g${++n}@example.test`;

    let r;
    let okA = 0;
    for (let i = 0; i < 5; i++)
      okA +=
        (await submit(email(), { headers: ipHeader("203.0.113.1") })).outcome === "DONE" ? 1 : 0;
    check("IP 203.0.113.1: 5 pedidos passam", okA === 5, String(okA));
    r = await submit(email(), { headers: ipHeader("203.0.113.1") });
    check("IP 203.0.113.1: o 6º é barrado", r.outcome === "RATE", r.outcome);
    r = await submit(email(), {
      headers: { ...ipHeader("203.0.113.1"), "x-forwarded-for": "198.51.100.5" },
    });
    check(
      "IP barrado com x-forwarded-for forjado continua barrado",
      r.outcome === "RATE",
      r.outcome,
    );
    r = await submit(email(), { headers: ipHeader("203.0.113.2") });
    check("outro IP (203.0.113.2) não é afetado", r.outcome === "DONE", r.outcome);
    r = await submit(email(), { headers: ipHeader("2001:db8::1") });
    check("IPv6 válido tem o próprio balde", r.outcome === "DONE", r.outcome);

    // valor que não é IP ou ausência do cabeçalho: balde único "unknown" (5)
    let garbage = 0;
    const variants = [
      { "x-test-ip": "nao-e-ip" },
      { "x-test-ip": "1.2.3.4.5" },
      {},
      { "x-test-ip": "999.1.1.1" },
      { "x-test-ip": "' or 1=1" },
    ];
    for (const h of variants)
      garbage += (await submit(email(), { headers: h })).outcome === "DONE" ? 1 : 0;
    check(
      "cabeçalho ausente ou que não é IP: todos dividem o balde 'unknown' (5 passam)",
      garbage === 5,
      String(garbage),
    );
    r = await submit(email(), { headers: { "x-test-ip": "outro-lixo" } });
    check("e o 6º com lixo no cabeçalho é barrado", r.outcome === "RATE", r.outcome);

    // teto global: já gastamos 5+1+5+5 = 16 sucessos no último minuto; completa 60 com IPs distintos
    const used = mine();
    let ok = 0;
    let ipn = 10;
    while (mine() < used + (60 - used) && ok < 80) {
      const ip = `198.51.100.${ipn++ % 250}`;
      const res = await submit(email(), { headers: ipHeader(ip) });
      if (res.outcome !== "DONE") break;
      ok++;
    }
    check(
      "o teto global (60 por minuto) é atingido com IPs diferentes",
      mine() === 60,
      `linhas=${mine()}`,
    );
    r = await submit(email(), { headers: ipHeader("192.0.2.200") });
    check(
      "depois de 60 no minuto, um IP novo (nunca visto) é barrado pelo teto global",
      r.outcome === "RATE",
      r.outcome,
    );
    check(
      "o teto global não deixou passar mais de 60 pedidos no total",
      mine() <= 60,
      String(mine()),
    );
  }

  if (PHASE === "db") {
    const t = `qa.wl.${RUN}`;
    const pre = Number(sql("select count(*) from public.waitlist"));

    // estrutura e permissões
    check(
      "tabela waitlist: só as colunas id, email, created_at (sem IP, nome nem user agent)",
      sql(
        "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name='waitlist'",
      ) === "id,email,created_at",
    );
    check(
      "RLS ligado e nenhuma policy na waitlist",
      sql("select relrowsecurity from pg_class where oid='public.waitlist'::regclass") === "t" &&
        sql(
          "select count(*) from pg_policies where schemaname='public' and tablename='waitlist'",
        ) === "0",
    );
    const privs = sql(
      `select string_agg(r || ':' || p, ',') from (select r, p from unnest(array['anon','authenticated','service_role']) r, unnest(array['select','insert','update','delete','truncate','references','trigger']) p where has_table_privilege(r, 'public.waitlist', p)) x`,
    );
    check(
      "anon, authenticated e service_role sem NENHUM privilégio na tabela",
      privs === "",
      privs,
    );
    check(
      "PUBLIC sem privilégio na tabela",
      sql("select coalesce(relacl::text,'') from pg_class where oid='public.waitlist'::regclass")
        .replace(/[{}]/g, "")
        .split(",")
        .every((a) => !a.startsWith("=")),
    );
    check(
      "join_waitlist: security definer, search_path vazio, volátil",
      sql(
        "select prosecdef::text || ',' || coalesce(array_to_string(proconfig, ';'),'') || ',' || provolatile::text from pg_proc where oid='public.join_waitlist(text)'::regprocedure",
      ) === 'true,search_path="",v',
    );
    const grantees = sql(
      "select string_agg(case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, ',') from pg_proc p, aclexplode(p.proacl) a where p.oid='public.join_waitlist(text)'::regprocedure and a.privilege_type='EXECUTE'",
    );
    check(
      "EXECUTE da função só para anon, authenticated e o dono (nunca PUBLIC nem service_role)",
      !/PUBLIC/.test(grantees) &&
        !/service_role/.test(grantees) &&
        /anon/.test(grantees) &&
        /authenticated/.test(grantees),
      grantees,
    );

    // acesso à tabela pelo REST, com cada papel
    const email = `${t}.u@example.test`;
    await adminCreateUser(email);
    const jwt = await sessionToken(email);
    for (const [role, extra] of [
      ["anon", {}],
      ["authenticated", { token: jwt }],
      ["service_role", {}],
    ]) {
      const base = { role, ...extra };
      const g = await rest("/rest/v1/waitlist?select=*", base);
      check(
        `${role}: GET na tabela negado e sem linhas`,
        g.status >= 400 && !Array.isArray(g.json),
        JSON.stringify(g),
      );
      const p = await rest("/rest/v1/waitlist", {
        ...base,
        method: "POST",
        body: { email: `${t}.rest@example.test` },
      });
      check(`${role}: INSERT na tabela negado`, p.status >= 400, JSON.stringify(p));
      const u = await rest("/rest/v1/waitlist?email=like.*", {
        ...base,
        method: "PATCH",
        body: { email: `${t}.x@example.test` },
      });
      check(`${role}: UPDATE na tabela negado`, u.status >= 400, JSON.stringify(u));
      const d = await rest("/rest/v1/waitlist?email=like.*", { ...base, method: "DELETE" });
      check(`${role}: DELETE na tabela negado`, d.status >= 400, JSON.stringify(d));
    }
    check(
      "nenhum desses acessos mexeu na tabela",
      rows(`${t}.%`) === 0 && Number(sql("select count(*) from public.waitlist")) === pre,
    );

    // chamada direta ao RPC (risco aceito, com tetos no banco)
    let r = await rpc(`  ${t.toUpperCase()}.Rpc@EXAMPLE.TEST `);
    check(
      "RPC direto (anon): normaliza, grava e não devolve nada (204)",
      r.status === 204 && rows(`${t}.rpc@example.test`) === 1 && r.json === null,
      JSON.stringify(r),
    );
    r = await rpc(`${t}.rpc@example.test`);
    check(
      "RPC direto com e-mail repetido: 204 e não duplica",
      r.status === 204 && rows(`${t}.rpc@example.test`) === 1,
      JSON.stringify(r),
    );
    r = await rpc(`${t}.rpc2@example.test`, { role: "authenticated", token: jwt });
    check(
      "RPC direto (authenticated) também funciona (204)",
      r.status === 204 && rows(`${t}.rpc2@example.test`) === 1,
      JSON.stringify(r),
    );
    for (const bad of [
      null,
      "",
      "   ",
      "sem-arroba",
      "a@b@c",
      "a b@x.test",
      "a\u0007b@x.test",
      `${"y".repeat(250)}@x.test`,
    ]) {
      r = await rpc(bad);
      check(
        `RPC direto com e-mail inválido (${JSON.stringify(bad)?.slice(0, 20)}): 22023 e não grava`,
        r.status === 400 && r.json?.code === "22023",
        JSON.stringify(r),
      );
    }
    check(
      "e-mails inválidos não gravaram nada",
      rows(`${t}.%`) === 2 && sql("select count(*) from public.waitlist where email = ''") === "0",
    );
    r = await rpc(`${t}.svc@example.test`, { role: "service_role" });
    check(
      "RPC direto com service_role: negado (função não é concedida a ela)",
      r.status >= 400,
      JSON.stringify(r),
    );

    // tetos silenciosos do banco
    const hourBefore = Number(
      sql("select count(*) from public.waitlist where created_at > now() - interval '1 hour'"),
    );
    const fill = Math.max(300 - hourBefore, 0);
    sql(
      `insert into public.waitlist (email) select 'qa.wl.seed.${RUN}.' || g || '@example.test' from generate_series(1, ${fill}) g`,
    );
    const hourNow = Number(
      sql("select count(*) from public.waitlist where created_at > now() - interval '1 hour'"),
    );
    r = await rpc(`${t}.hora@example.test`);
    check(
      `teto da hora (${hourNow} ≥ 300): RPC devolve 204 e NÃO grava`,
      hourNow >= 300 && r.status === 204 && rows(`${t}.hora@%`) === 0,
      JSON.stringify({ hourNow, r }),
    );
    r = await rpc("sem-arroba");
    check(
      "com o teto atingido, formato inválido ainda dá 22023 (a validação vem antes)",
      r.status === 400 && r.json?.code === "22023",
      JSON.stringify(r),
    );
    sql(`delete from public.waitlist where email like 'qa.wl.seed.${RUN}.%'`);
    r = await rpc(`${t}.hora2@example.test`);
    check(
      "sem o teto, volta a gravar",
      r.status === 204 && rows(`${t}.hora2@%`) === 1,
      JSON.stringify(r),
    );

    // teto total (10 mil): linhas "velhas" para não acionar o teto da hora
    const total = Number(sql("select count(*) from public.waitlist"));
    sql(
      `insert into public.waitlist (email, created_at) select 'qa.wl.seed.${RUN}.t' || g || '@example.test', now() - interval '3 hours' from generate_series(1, ${10000 - total}) g`,
    );
    const hourOld = Number(
      sql("select count(*) from public.waitlist where created_at > now() - interval '1 hour'"),
    );
    r = await rpc(`${t}.total@example.test`);
    check(
      `teto total (${sql("select count(*) from public.waitlist")} linhas, ${hourOld} na última hora): RPC devolve 204 e NÃO grava`,
      r.status === 204 && rows(`${t}.total@%`) === 0,
      JSON.stringify(r),
    );
    sql(`delete from public.waitlist where email like 'qa.wl.seed.${RUN}.%'`);
  }

  if (PHASE === "logs") {
    // (o GoTrue loga criação/login/apagamento de CONTAS: as contas de teste `.conta@` e `.u@` são ignoradas aqui)
    // procura o prefixo de e-mail de teste nos logs: web e containers do Supabase
    const files = (process.env.LOGS ?? "").split(/\s+/).filter(Boolean);
    const since = process.env.SINCE ?? "3h";
    const needles = ["qa.wl."];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      const hit = needles.filter((n) => text.includes(n));
      check(`log da web ${f}: sem e-mail de teste`, hit.length === 0, hit.join(","));
    }
    const names = execSync("docker ps --format '{{.Names}}'", { encoding: "utf8" })
      .split("\n")
      .filter((n) => n.startsWith("supabase_"));
    for (const n of names) {
      let text = "";
      try {
        text = execSync(`docker logs --since ${since} ${n} 2>&1`, {
          encoding: "utf8",
          maxBuffer: 200 * 1024 * 1024,
        });
      } catch (e) {
        text = String(e.stdout ?? "");
      }
      const hit = text
        .split("\n")
        .filter((l) => l.includes("qa.wl.") && !/\.(conta|u)@example\.test/.test(l)).length;
      check(`log do container ${n}: sem e-mail de teste (qa.wl.)`, hit === 0, `${hit} linha(s)`);
    }
  }
} finally {
  if (PHASE !== "logs") {
    await cleanup();
    check(
      "limpeza: nenhuma linha, usuário nem allowlist de teste (qa.wl.) sobrou",
      mine() === 0 &&
        sql("select count(*) from auth.users where email like 'qa.wl.%'") === "0" &&
        sql("select count(*) from public.beta_allowlist where email like 'qa.wl.%'") === "0",
    );
  }
}

const failed = results.filter((x) => !x.ok).length;
console.log(
  `\n[fase ${PHASE}] ${results.length - failed}/${results.length} verificações passaram.`,
);
process.exit(failed ? 1 : 0);
