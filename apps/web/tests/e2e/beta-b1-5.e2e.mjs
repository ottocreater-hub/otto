#!/usr/bin/env node
/**
 * Validação ao vivo do beta fechado (B1.5, plano 7.12): gancho before_user_created + tabela beta_allowlist.
 * Roteiro da QA: NÃO roda no `pnpm test` (não termina em .test.*). Fala só com o Supabase local (Auth/REST);
 * não precisa da web. Rode da raiz do repositório:  node apps/web/tests/e2e/beta-b1-5.e2e.mjs
 *
 * Usuários de teste são sempre @example.test (único domínio da lista). Os e-mails em @example.org são só tentativas
 * de cadastro que o gancho deve recusar (ou o e-mail exato da linha temporária). Usa só domínios reservados (example.test = permitido; example.org / example.invalid = fora da lista).
 * Cria usuários e UMA linha temporária em beta_allowlist (e-mail exato) e apaga tudo no fim.
 * Nunca imprime chave nem token. Sai com código 1 se algo falhar.
 */
import { execFileSync, execSync } from "node:child_process";

const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_dino";
const RUN = Date.now().toString(36);
const PASSWORD = "QaBeta!2026x";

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
const userCount = (like) =>
  Number(sql(`select count(*) from auth.users where lower(email) like '${like}'`));

async function call(path, { method = "POST", body, headers = {} } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json", ...headers },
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
const signup = (email) => call("/auth/v1/signup", { body: { email, password: PASSWORD } });
const refused = (r) => r.status === 403 && r.json?.msg === "signup_not_allowed";

const prefix = `qa.b15.${RUN}`;
const created = [];
const tempEmail = `${prefix}.vip@example.org`;

try {
  // --- recusa fora da lista -------------------------------------------------------------------------------
  const before = userCount(`${prefix}%`);
  let r = await signup(`${prefix}.fora@example.org`);
  check("fora da lista (@example.org) → 403 signup_not_allowed", refused(r), JSON.stringify(r));
  check(
    "a recusa não deixou usuário no banco",
    userCount(`${prefix}.fora@%`) === 0 && before === 0,
  );
  check(
    "a recusa não vaza texto interno (corpo só com code/error_code/msg)",
    r.json && Object.keys(r.json).every((k) => ["code", "error_code", "msg"].includes(k)),
    JSON.stringify(r.json),
  );

  // --- tentativas de burlar o casamento de domínio ---------------------------------------------------------
  const evil = {
    "subdomínio (a@sub.example.test)": `${prefix}.a@sub.example.test`,
    "domínio com sufixo (a@example.test.evil.org)": `${prefix}.b@example.test.evil.org`,
    "domínio com prefixo (a@evilexample.test)": `${prefix}.c@evilexample.test`,
    "domínio parecido (a@example.testx)": `${prefix}.d@example.testx`,
    "homóglifo cirílico (a@exаmple.test)": `${prefix}.e@exаmple.test`,
    "domínio com ponto final (a@example.test.)": `${prefix}.f@example.test.`,
    'aspas com @ no local ("x@example.test"@example.org)': `"${prefix}.g@example.test"@example.org`,
    "dois @ (a@example.org@example.test)": `${prefix}.h@example.org@example.test`,
    "espaço no meio (a b@example.org)": `${prefix}.i b@example.org`,
    "quebra de linha no fim (…@example.org%0A@example.test)": `${prefix}.j@example.org\n@example.test`,
    "tag + em domínio fora da lista": `${prefix}.k+example.test@example.org`,
  };
  for (const [name, email] of Object.entries(evil)) {
    r = await signup(email);
    check(`tentativa de burla: ${name} → não cria usuário`, r.status >= 400, JSON.stringify(r));
  }
  check("nenhuma tentativa de burla criou usuário", userCount(`%${prefix}%`) === 0);

  // --- outros caminhos de criação de conta ----------------------------------------------------------------
  r = await call("/auth/v1/signup", { body: {} });
  check("cadastro anônimo (corpo vazio) → não cria usuário", r.status >= 400, JSON.stringify(r));
  r = await call("/auth/v1/signup", { body: { phone: "+15555550100", password: PASSWORD } });
  check("cadastro por telefone → não cria usuário", r.status >= 400, JSON.stringify(r));
  r = await call("/auth/v1/otp", {
    body: { email: `${prefix}.otp@example.org`, create_user: true },
  });
  check(
    "OTP/magic link com create_user para e-mail fora da lista → recusado",
    r.status >= 400,
    JSON.stringify(r),
  );
  check("o OTP não criou usuário", userCount(`${prefix}.otp@%`) === 0);
  r = await call("/auth/v1/magiclink", { body: { email: `${prefix}.ml@example.org` } });
  check(
    "magiclink para e-mail fora da lista → não cria usuário",
    userCount(`${prefix}.ml@%`) === 0,
    JSON.stringify(r),
  );
  r = await call("/auth/v1/recover", { body: { email: `${prefix}.rec@example.org` } });
  check(
    "recover para e-mail inexistente → não cria usuário",
    userCount(`${prefix}.rec@%`) === 0,
    JSON.stringify(r),
  );

  // --- permitido ------------------------------------------------------------------------------------------
  r = await signup(`${prefix}.ok@example.test`);
  check(
    "@example.test → 200 e usuário criado",
    r.status === 200 && userCount(`${prefix}.ok@example.test`) === 1,
    JSON.stringify(r),
  );
  r = await signup(`  ${prefix.toUpperCase()}.CAPS@EXAMPLE.TEST `);
  const capsOk = r.status === 200 || r.status === 422 || r.status === 400;
  check(
    "@EXAMPLE.TEST com maiúsculas e espaços não é recusado pelo gancho",
    capsOk && !refused(r),
    JSON.stringify(r),
  );

  // --- e-mail exato na lista (linha temporária) ---------------------------------------------------------
  sql(
    `insert into public.beta_allowlist (email, note) values ('${tempEmail}', 'qa b1.5 temporario')`,
  );
  r = await signup(tempEmail);
  check(
    "e-mail exato na lista (@example.org) → 200",
    r.status === 200 && userCount(tempEmail) === 1,
    JSON.stringify(r),
  );
  r = await signup(`${prefix}.outro@example.org`);
  check(
    "outro e-mail do mesmo domínio (só o e-mail exato está na lista) → 403",
    refused(r),
    JSON.stringify(r),
  );
  r = await signup(`x+${tempEmail}`);
  check("variação com + do e-mail da lista → 403", r.status >= 400, JSON.stringify(r));
  sql(`delete from public.beta_allowlist where email = '${tempEmail}'`);
  check(
    "linha temporária removida da allowlist",
    sql(`select count(*) from public.beta_allowlist where email = '${tempEmail}'`) === "0",
  );

  // --- acesso à tabela e à função ------------------------------------------------------------------------
  r = await call("/rest/v1/beta_allowlist?select=*", { method: "GET" });
  check(
    "anon não lê beta_allowlist (REST)",
    r.status >= 400 && !Array.isArray(r.json),
    JSON.stringify(r),
  );
  r = await call("/rest/v1/rpc/before_user_created_hook", {
    body: { event: { user: { email: "a@example.test" } } },
  });
  check(
    "anon não executa a função do gancho (RPC)",
    r.status >= 400 && !r.json?.error?.http_code,
    JSON.stringify(r),
  );

  const admin = await call("/auth/v1/admin/users", {
    body: { email: `${prefix}.sess@example.test`, password: PASSWORD, email_confirm: true },
    headers: { Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`, apikey: status.SECRET_KEY },
  });
  const login = await call("/auth/v1/token?grant_type=password", {
    body: { email: `${prefix}.sess@example.test`, password: PASSWORD },
  });
  const jwt = login.json?.access_token;
  check(
    "sessão de usuário criada para o teste de acesso",
    Boolean(jwt) && admin.status < 300,
    JSON.stringify(admin.status),
  );
  r = await call("/rest/v1/beta_allowlist?select=*", {
    method: "GET",
    headers: { Authorization: `Bearer ${jwt}` },
  });
  check(
    "authenticated não lê beta_allowlist (REST)",
    r.status >= 400 && !Array.isArray(r.json),
    JSON.stringify(r),
  );
  r = await call("/rest/v1/beta_allowlist", {
    body: { domain: "evil.test" },
    headers: { Authorization: `Bearer ${jwt}`, Prefer: "return=minimal" },
  });
  check("authenticated não insere em beta_allowlist (REST)", r.status >= 400, JSON.stringify(r));
  r = await call("/rest/v1/rpc/before_user_created_hook", {
    body: { event: { user: { email: "a@example.test" } } },
    headers: { Authorization: `Bearer ${jwt}` },
  });
  check(
    "authenticated não executa a função do gancho (RPC)",
    r.status >= 400 && !r.json?.error?.http_code,
    JSON.stringify(r),
  );
  const svc = { Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`, apikey: status.SECRET_KEY };
  r = await call("/rest/v1/beta_allowlist?select=*", { method: "GET", headers: svc });
  check(
    "service_role não lê beta_allowlist pelo REST",
    r.status >= 400 && !Array.isArray(r.json),
    JSON.stringify(r),
  );
  check(
    "a allowlist local só tem o domínio example.test",
    sql("select string_agg(coalesce(email,domain), ',' order by 1) from public.beta_allowlist") ===
      "example.test",
  );

  // --- admin API (caracterização da 7.12): OPT-IN, pois cria um usuário FORA da lista. Usuário de teste normal
  // --- deve ser sempre @example.test; rode com ADMIN_PROBE=1 só para reconferir o comportamento do gancho.
  if (process.env.ADMIN_PROBE === "1") {
    r = await call("/auth/v1/admin/users", {
      body: { email: `${prefix}.adm@example.org`, password: PASSWORD, email_confirm: true },
      headers: svc,
    });
    check(
      "admin API (chave secreta) cria usuário fora da lista (comportamento documentado, só servidor)",
      r.status < 300 && userCount(`${prefix}.adm@example.org`) === 1,
      JSON.stringify(r.status),
    );
  }
} finally {
  // limpeza: usuários de teste por SQL no auth (cascata) + allowlist temporária
  try {
    sql(`delete from public.beta_allowlist where email = '${tempEmail}'`);
    const ids = sql(`select id from auth.users where lower(email) like '%${prefix}%'`)
      .split("\n")
      .filter(Boolean);
    for (const id of ids) {
      const res = await fetch(`${API}/auth/v1/admin/users/${id}`, {
        method: "DELETE",
        headers: { apikey: status.SECRET_KEY, Authorization: `Bearer ${status.SERVICE_ROLE_KEY}` },
      });
      created.push(res.status);
    }
    const left = userCount(`%${prefix}%`);
    check("limpeza: nenhum usuário nem linha temporária de teste ficou", left === 0);
  } catch (e) {
    check("limpeza", false, String(e));
  }
}

const failed = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram.`);
process.exit(failed ? 1 : 0);
