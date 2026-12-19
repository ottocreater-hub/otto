#!/usr/bin/env node
/**
 * Validação ao vivo do site em en, es e pt-BR (plano docs/planos/i18n.md §6; roteiro em docs/planos/i18n-roteiro-qa.md).
 * Roteiro da QA: NÃO roda no `pnpm test` (não termina em .test.*). Rode da raiz do repositório, na branch que tem a i18n:
 *
 *   PHASE=http COUNTRY=on  WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/i18n.e2e.mjs   # web COM DINO_TRUSTED_COUNTRY_HEADER=x-test-country
 *   PHASE=http COUNTRY=off WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/i18n.e2e.mjs   # web SEM a env (o país deve ser ignorado)
 *   PHASE=db   node apps/web/tests/e2e/i18n.e2e.mjs      # colunas locale, checks, sweep worker_lost, paridade com @dino/shared (precisa da migration da Júlia)
 *   PHASE=app  WEB_URL=http://127.0.0.1:3200 node apps/web/tests/e2e/i18n.e2e.mjs   # telas logadas x 3 idiomas, erros por código, texto do banco nunca na tela
 *   PHASE=clean node apps/web/tests/e2e/i18n.e2e.mjs     # só apaga o que o roteiro criou (prefixo qa.i18n.)
 *
 * Camadas: `http` e `app` falam com a web por HTTP (sem navegador). O que só o navegador mostra (layout estourando,
 * seletor persistindo depois de logout/login, fontes com ñ ã ç) está nos casos manuais do roteiro (grupo M).
 * Os limites da web são em memória de UM processo: reinicie a web entre rodadas se aparecer "too many".
 * Usa só `@example.test` com o prefixo `qa.i18n.`; apaga no fim só o que tem esse prefixo (nunca db:reset). Nunca imprime
 * chave, token nem cookie de sessão. Linhas "INFO" são observações (comportamento que o plano não fixa), não falhas.
 * Sai com código 1 se algum PASSOU/FALHOU falhar.
 */
import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const PHASE = process.env.PHASE ?? "http";
const WEB = process.env.WEB_URL ?? "http://127.0.0.1:3200";
const COUNTRY_HEADER = process.env.COUNTRY_HEADER ?? "x-test-country";
const COUNTRY_ON = (process.env.COUNTRY ?? "on") === "on";
const DB_CONTAINER = process.env.DB_CONTAINER ?? "supabase_db_dino";
const RUN = Date.now().toString(36);
// O `next dev` troca o Cache-Control por "no-store, must-revalidate": o "private" só se confere em build de produção
// (`pnpm --filter web build` e `next start -p 3200`) com PROD=1. Em dev, basta no-store e nada de public/s-maxage.
const PROD = process.env.PROD === "1";
// KEEP=1 (só PHASE=app): não apaga o usuário de teste no fim, para os casos manuais no navegador; grava os ids em /tmp/i18n-seed.json. Depois: PHASE=clean.
const KEEP = process.env.KEEP === "1";
const ccPrivate = (cc) =>
  /no-store/i.test(cc) && !/public|s-maxage/i.test(cc) && (!PROD || /private/i.test(cc));
const PASSWORD = "QaI18n!2026xyz";
const PREFIX = "qa.i18n.";

const results = [];
function check(id, name, ok, detail = "") {
  results.push({ id, ok });
  console.log(`${ok ? "PASSOU" : "FALHOU"}  ${id}  ${name}${ok ? "" : `  -> ${detail}`}`);
}
const info = (id, name, detail = "") => console.log(`INFO    ${id}  ${name}  ${detail}`);

/* ------------------------------------------------------------------ textos esperados (Marina, docs/design/textos/i18n) */
const LOCALES = ["en", "es", "pt-BR"];
const SEGMENT = { en: "en", es: "es", "pt-BR": "pt" };
const HTML_LANG = { en: "en", es: "es", "pt-BR": "pt-BR" };
const OG_LOCALE = { en: "en_US", es: "es_ES", "pt-BR": "pt_BR" };
// Arquivos publicados pelo Pedro em /og (copiados de docs/design/mascote/og).
const OG_FILE = { en: "og-en.png", es: "og-es.png", "pt-BR": "og-pt.png" };

const T = {
  title: {
    en: "Dino · Let Dino break your app before your users do",
    es: "Dino · Deja que Dino rompa tu app antes que tus usuarios",
    "pt-BR": "Dino · Deixe o Dino quebrar seu app antes dos seus usuários",
  },
  hero1: { en: "You built it with AI.", es: "Lo creaste con IA.", "pt-BR": "Você criou com IA." },
  howTitle: {
    en: "Three steps. No test plan.",
    es: "Tres pasos. Sin plan de pruebas.",
    "pt-BR": "Três passos. Sem plano de testes.",
  },
  // Frase do mascaramento: fiel palavra por palavra (são CAMPOS de senha, e-mail e cartão).
  mask1: {
    en: "Screenshots with password, email and card fields masked",
    es: "Capturas de pantalla con los campos de contraseña, correo electrónico y tarjeta enmascarados",
    "pt-BR": "Capturas de tela com campos de senha, e-mail e cartão mascarados",
  },
  mask6: {
    en: "Password, email and card fields are masked before the screenshot is saved, and screenshots are deleted after 30 days.",
    es: "Los campos de contraseña, correo electrónico y tarjeta se enmascaran antes de guardar la captura, y las capturas se borran a los 30 días.",
    "pt-BR":
      "Os campos de senha, e-mail e cartão são mascarados antes de a captura ser salva, e as capturas são apagadas depois de 30 dias.",
  },
  faqTitle: {
    en: "Questions, answered.",
    es: "Preguntas, respondidas.",
    "pt-BR": "Perguntas, respondidas.",
  },
  footerCopy: {
    en: "© 2026 Dino. Made with a magnifying glass.",
    es: "© 2026 Dino. Hecho con lupa.",
    "pt-BR": "© 2026 Dino. Feito com lupa.",
  },
  waitlistTitleTag: {
    en: "Join the waitlist · Dino",
    es: "Únete a la lista de espera · Dino",
    "pt-BR": "Entre na lista de espera · Dino",
  },
  waitlistDesc: {
    en: "Dino is in private beta. Leave your email and we'll let you know when there's a spot for you.",
    es: "Dino está en beta privada. Deja tu correo y te avisaremos cuando haya un lugar para ti.",
    "pt-BR":
      "O Dino está em beta fechado. Deixe seu e-mail e vamos te avisar quando abrir uma vaga para você.",
  },
  waitlistPrivacy: {
    en: "We'll only use your email to tell you when your spot is ready.",
    es: "Solo usaremos tu correo para avisarte cuando tu lugar esté listo.",
    "pt-BR": "Só vamos usar seu e-mail para avisar quando sua vaga estiver liberada.",
  },
  langLabel: { en: "Language", es: "Idioma", "pt-BR": "Idioma" },
  failedTitle: {
    en: "Dino couldn't test your app",
    es: "Dino no pudo probar tu app",
    "pt-BR": "O Dino não conseguiu testar seu app",
  },
  failedFootnote: {
    en: "Nothing on your site was changed.",
    es: "No se cambió nada en tu sitio.",
    "pt-BR": "Nada no seu site foi alterado.",
  },
  tryAgain: { en: "Try again", es: "Intentar de nuevo", "pt-BR": "Tentar de novo" },
  backToProject: { en: "Back to project", es: "Volver al proyecto", "pt-BR": "Voltar ao projeto" },
  authLabel: {
    en: "I own this app or have explicit permission to test it.",
    es: "Esta app es mía o tengo permiso explícito para probarla.",
    "pt-BR": "Este app é meu ou tenho permissão explícita para testá-lo.",
  },
  authNoteCourtesy: {
    en: null,
    es: "Traducción de cortesía. Si hay diferencias, prevalece la versión en inglés.",
    "pt-BR": "Tradução de cortesia. Em caso de diferença, vale a versão em inglês.",
  },
};

/** Motivo (título da falha) e frase de apoio por error_code (erros-de-scan.md §1 e §2). */
const SCAN_REASON = {
  target_blocked: {
    en: "The address you entered points somewhere Dino isn't allowed to test.",
    es: "La dirección que escribiste apunta a un lugar que Dino no tiene permitido probar.",
    "pt-BR": "O endereço que você informou aponta para um lugar que o Dino não pode testar.",
  },
  invalid_target: {
    en: "The address you entered isn't a web address Dino can test.",
    es: "La dirección que escribiste no es una dirección web que Dino pueda probar.",
    "pt-BR": "O endereço que você informou não é um endereço web que o Dino consegue testar.",
  },
  timeout: {
    en: "Dino ran out of time before the test could finish.",
    es: "A Dino se le acabó el tiempo antes de terminar la prueba.",
    "pt-BR": "O tempo do Dino acabou antes de o teste terminar.",
  },
  worker_lost: {
    en: "Dino's test stopped unexpectedly before it could finish.",
    es: "La prueba de Dino se detuvo de forma inesperada antes de terminar.",
    "pt-BR": "O teste do Dino parou de forma inesperada antes de terminar.",
  },
  internal_error: {
    en: "Something went wrong on Dino's side while running this test.",
    es: "Algo salió mal por parte de Dino durante la prueba.",
    "pt-BR": "Algo deu errado do lado do Dino durante o teste.",
  },
};
const SUPPORT_OURS = {
  en: "This is on our side, not a bug in your app.",
  es: "El problema fue por nuestra parte, no es un bug en tu app.",
  "pt-BR": "O problema foi do nosso lado, não é um bug no seu app.",
};
const SCAN_SUPPORT = {
  target_blocked: {
    en: "This isn't a bug in your app. For safety, Dino only visits public web addresses.",
    es: "Esto no es un bug en tu app. Por seguridad, Dino solo visita direcciones públicas.",
    "pt-BR": "Isso não é um bug no seu app. Por segurança, o Dino só visita endereços públicos.",
  },
  invalid_target: {
    en: "This isn't a bug in your app. Check the address saved in this project.",
    es: "Esto no es un bug en tu app. Revisa la dirección guardada en este proyecto.",
    "pt-BR": "Isso não é um bug no seu app. Confira o endereço salvo neste projeto.",
  },
  timeout: SUPPORT_OURS,
  worker_lost: SUPPORT_OURS,
  internal_error: SUPPORT_OURS,
};
const SUPPORT_OURS_ALL = SUPPORT_OURS;
/** Códigos em que "Try again" NÃO pode aparecer (falha de novo do mesmo jeito e gasta o limite diário). */
const NO_RETRY = ["target_blocked", "invalid_target"];
/** O texto novo, em inglês, que a Júlia grava no banco para worker_lost (só log e suporte). */
const WORKER_LOST_DB_TEXT = "Dino's test stopped unexpectedly before it could finish.";
const WORKER_LOST_OLD_TEXT = "Dino lost the worker that was running this test.";

/** Trechos em inglês que NÃO podem aparecer em es e pt-BR (são textos de interface; nomes de marca ficam de fora). */
const EN_LEFTOVERS = {
  landing: [
    "Paste your app's URL",
    "Let Dino break it first",
    "How it works",
    "Questions, answered",
    "Log in",
    "Sign up",
    "Join the waitlist",
    "Honest by design",
    "Proof, not opinions",
    "Made with a magnifying glass",
  ],
  auth: [
    "Log in",
    "Create an account",
    "Welcome back",
    "New to Dino",
    "Forgot password",
    "Password",
    "Email",
    "Sign up",
    "Join the waitlist",
  ],
  app: [
    "Dashboard",
    "New project",
    "Run scan",
    "Log out",
    "Back to project",
    "Try again",
    "Couldn't test",
    "Scan ID",
    "Not tested",
    "What we checked",
    "Fix prompt",
    "Copy prompt",
    "Cancel",
    "checks",
  ],
};

/* ------------------------------------------------------------------ helpers de HTTP e de HTML */
// palavra inteira: "Cancel" não pode casar dentro de "Cancelar"/"Cancelada"
const hasWord = (txt, w) =>
  new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "u").test(
    txt,
  );
function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}
function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) {
    out[m[1].toLowerCase()] = m[2]
      .replace(/&amp;/g, "&")
      .replace(/&#x27;/g, "'")
      .replace(/&quot;/g, '"');
  }
  return out;
}
const tags = (html, name) =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => attrs(m[0]));
const meta = (html, key) =>
  tags(html, "meta")
    .filter((a) => a.property === key || a.name === key)
    .map((a) => a.content);
const htmlLang = (html) => /<html\b[^>]*\blang="([^"]*)"/.exec(html)?.[1] ?? null;
const titleTag = (html) => textOf(/<title[^>]*>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? "");

/** GET sem seguir redirect. `cookie` é string "a=b; c=d". Devolve status, headers úteis e corpo. */
async function get(path, { cookie, headers = {}, method = "GET", body } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  let res;
  try {
    res = await fetch(`${WEB}${path}`, { method, headers: h, body, redirect: "manual" });
  } catch (e) {
    // o cliente do Node recusa valores de cabeçalho inválidos (CR/LF, NUL): não chega ao servidor
    return {
      status: 0,
      text: "",
      location: null,
      locPath: null,
      cc: "",
      vary: "",
      setCookie: [],
      ct: "",
      lang: null,
      clientError: String(e.message).slice(0, 80),
    };
  }
  const text = await res.text();
  const loc = res.headers.get("location");
  return {
    status: res.status,
    text,
    location: loc,
    locPath: loc ? new URL(loc, WEB).pathname + new URL(loc, WEB).search : null,
    cc: res.headers.get("cache-control") ?? "",
    vary: res.headers.get("vary") ?? "",
    setCookie: res.headers.getSetCookie?.() ?? [],
    ct: res.headers.get("content-type") ?? "",
    lang: htmlLang(text),
  };
}
const localeOfLocation = (locPath) => {
  const m = /^\/(en|es|pt)(\/|$|\?)/.exec(locPath ?? "");
  return m ? Object.keys(SEGMENT).find((k) => SEGMENT[k] === m[1]) : null;
};
/** Negociação de `/`: devolve o idioma para o qual o 307 aponta. */
async function negotiate({ cookie, al, country } = {}) {
  const headers = {};
  if (al !== undefined) headers["accept-language"] = al;
  if (country !== undefined) headers[COUNTRY_HEADER] = country;
  const r = await get("/", { cookie, headers });
  return {
    ...r,
    picked: r.status === 307 || r.status === 302 ? localeOfLocation(r.locPath) : null,
  };
}

/* ------------------------------------------------------------------ banco, usuários e sessão */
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
/** Monta o cookie de sessão do @supabase/ssr (`sb-<ref>-auth-token`, base64url, em pedaços de 3180) sem imprimir nada. */
async function sessionCookie(email) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: status.PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login falhou: ${res.status}`);
  const session = await res.json();
  const ref = new URL(API).hostname.split(".")[0];
  const name = `sb-${ref}-auth-token`;
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  if (value.length <= 3180) return `${name}=${value}`;
  const parts = value.match(/.{1,3180}/g);
  return parts.map((p, i) => `${name}.${i}=${p}`).join("; ");
}
const withLocale = (cookie, loc) => `${cookie}; dino_locale=${loc}`;

function finish() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} verificações passaram.`);
  if (failed.length) console.log(`Falharam: ${failed.map((f) => f.id).join(", ")}`);
  process.exit(failed.length ? 1 : 0);
}

/* ================================================================== FASE http */
async function phaseHttp() {
  // ---- D: detecção em `/` (cookie > país > Accept-Language > en)
  const cases = [
    // [id, nome, opções, esperado, só com COUNTRY=on?]
    ["I18N-D01", "sem nada → en", {}, "en"],
    ["I18N-D02", "Accept-Language pt-BR → pt", { al: "pt-BR,pt;q=0.9,en;q=0.8" }, "pt-BR"],
    ["I18N-D03", "Accept-Language pt-PT → pt", { al: "pt-PT" }, "pt-BR"],
    ["I18N-D04", "Accept-Language es-419 → es", { al: "es-419" }, "es"],
    ["I18N-D05", "Accept-Language es-ES → es", { al: "es-ES,es;q=0.9" }, "es"],
    ["I18N-D06", "q-values: en;q=0.9 vence es;q=0.5", { al: "es;q=0.5,en;q=0.9" }, "en"],
    [
      "I18N-D07",
      "primeiro idioma não suportado, segundo sim",
      { al: "fr-FR,fr;q=0.9,es;q=0.8" },
      "es",
    ],
    ["I18N-D08", "só idiomas não suportados → en", { al: "fr,de;q=0.8,ja;q=0.5" }, "en"],
    ["I18N-D09", "lixo no Accept-Language → en", { al: ";;;,,,q=,*;q=x,;q=;;" }, "en"],
    ["I18N-D10", "Accept-Language '*' → en", { al: "*" }, "en"],
    [
      "I18N-D11",
      "cookie es vence Accept-Language pt",
      { cookie: "dino_locale=es", al: "pt-BR" },
      "es",
    ],
    [
      "I18N-D12",
      "cookie pt-BR vence Accept-Language en",
      { cookie: "dino_locale=pt-BR", al: "en" },
      "pt-BR",
    ],
    [
      "I18N-D13",
      "cookie en vence Accept-Language pt",
      { cookie: "dino_locale=en", al: "pt-BR" },
      "en",
    ],
  ];
  for (const [id, name, opt, want] of cases) {
    const r = await negotiate(opt);
    check(id, name, r.picked === want, `status ${r.status}, location ${r.location}`);
  }
  if (COUNTRY_ON) {
    const byCountry = [
      ["I18N-D20", "país BR → pt", "BR", "pt-BR"],
      ["I18N-D21", "país PT → pt", "PT", "pt-BR"],
      ["I18N-D22", "país MX → es", "MX", "es"],
      ["I18N-D23", "país AR → es", "AR", "es"],
      ["I18N-D24", "país CO → es", "CO", "es"],
      ["I18N-D25", "país ES → es", "ES", "es"],
      ["I18N-D26", "país CL → es", "CL", "es"],
      ["I18N-D27", "país US → en", "US", "en"],
      ["I18N-D28", "país DE → en", "DE", "en"],
      ["I18N-D29", "país XX (inexistente) → en", "XX", "en"],
    ];
    for (const [id, name, c, want] of byCountry) {
      const r = await negotiate({ country: c });
      check(
        id,
        name,
        r.picked === want,
        `picked ${r.picked} (a web foi iniciada com DINO_TRUSTED_COUNTRY_HEADER=${COUNTRY_HEADER}?)`,
      );
    }
    for (const [id, name, value, want] of [
      ["I18N-D30", "país inválido 'BRA' (3 letras) → ignora, cai no Accept-Language", "BRA", "es"],
      ["I18N-D31", "país '<script>' → ignora", "<script>", "es"],
      ["I18N-D32", "país vazio → ignora", "", "es"],
      ["I18N-D33", "país com 10 KB → ignora e não estoura", "B".repeat(10240), "es"],
    ]) {
      const r = await negotiate({ country: value, al: "es" });
      check(id, name, r.picked === want, `picked ${r.picked}, status ${r.status}`);
    }
    {
      const r = await negotiate({ country: "br", al: "es" });
      info(
        "I18N-D34",
        "país em minúsculas 'br' (o plano exige ^[A-Z]{2}$)",
        `→ ${r.picked} (es = ignorado; pt = normalizado)`,
      );
    }
    for (const [id, name, opt, want] of [
      ["I18N-D40", "país BR vence Accept-Language es", { country: "BR", al: "es" }, "pt-BR"],
      ["I18N-D41", "país US vence Accept-Language pt", { country: "US", al: "pt-BR" }, "en"],
      ["I18N-D42", "cookie en vence país BR", { cookie: "dino_locale=en", country: "BR" }, "en"],
      [
        "I18N-D43",
        "cookie es vence país BR e Accept-Language pt",
        { cookie: "dino_locale=es", country: "BR", al: "pt-BR" },
        "es",
      ],
      [
        "I18N-D44",
        "cookie inválido cai no país (BR → pt)",
        { cookie: "dino_locale=xx", country: "BR" },
        "pt-BR",
      ],
    ]) {
      const r = await negotiate(opt);
      check(id, name, r.picked === want, `picked ${r.picked}`);
    }
  } else {
    for (const [id, name, c, al, want] of [
      ["I18N-D50", "web SEM a env: país BR é ignorado (Accept-Language en → en)", "BR", "en", "en"],
      [
        "I18N-D51",
        "web SEM a env: país US é ignorado (Accept-Language pt → pt)",
        "US",
        "pt-BR",
        "pt-BR",
      ],
    ]) {
      const r = await negotiate({ country: c, al });
      check(id, name, r.picked === want, `picked ${r.picked}`);
    }
  }

  // ---- D: cookie inválido nunca vence nem é refletido
  const badCookies = [
    "xx",
    "PT",
    "EN",
    "fr",
    "pt_BR",
    "",
    " ",
    "<script>alert(1)</script>",
    "%3Cscript%3Ealert(1)%3C/script%3E",
    "__proto__",
    "constructor",
    "toString",
    'pt-BR"',
    "a".repeat(4000),
    "%00",
    "../../etc/passwd",
  ];
  let i = 0;
  for (const v of badCookies) {
    i += 1;
    const id = `I18N-D6${String(i).padStart(2, "0")}`;
    const r = await negotiate({ cookie: `dino_locale=${v}`, al: "es" });
    const reflected =
      v.length > 3 &&
      (r.text.includes(v) || r.setCookie.join(" ").includes(v) || (r.location ?? "").includes(v));
    check(
      id,
      `cookie inválido ${JSON.stringify(v.slice(0, 24))} cai no próximo passo (Accept-Language es) e não é refletido`,
      r.picked === "es" && !reflected && r.status < 500,
      `picked ${r.picked}, status ${r.status}, refletido ${reflected}`,
    );
  }
  {
    const r = await negotiate({ cookie: "dino_locale=pt", al: "en" });
    info(
      "I18N-D80",
      "cookie com o segmento 'pt' (o valor válido deveria ser 'pt-BR')",
      `→ ${r.picked} (en = rejeitado, pt = aceito como apelido)`,
    );
  }
  {
    const r = await negotiate({ cookie: "dino_locale=es; dino_locale=pt-BR" });
    info("I18N-D81", "dois cookies dino_locale na mesma requisição", `→ ${r.picked}`);
  }

  // ---- D: Accept-Language de 10 KB e de milhares de entradas (sem travar)
  for (const [id, name, al] of [
    ["I18N-D90", "Accept-Language de 10 KB de um idioma só", "es,".repeat(3400)],
    [
      "I18N-D91",
      "Accept-Language de 10 KB com q-values",
      Array.from({ length: 900 }, (_, k) => `xx-${k};q=0.${(k % 9) + 1}`).join(","),
    ],
    [
      "I18N-D92",
      "Accept-Language 10 KB de lixo (backtracking)",
      `${"a".repeat(5000)};q=${"1".repeat(5000)}`,
    ],
    [
      "I18N-D93",
      "Accept-Language: 'pt' só na 11ª entrada (limite de 10) → en",
      `${Array.from({ length: 10 }, (_, k) => `xx${k}`).join(",")},pt`,
    ],
    [
      "I18N-D94",
      "Accept-Language: 'pt' na 10ª entrada → pt",
      `${Array.from({ length: 9 }, (_, k) => `xx${k}`).join(",")},pt`,
    ],
  ]) {
    const t0 = Date.now();
    const r = await negotiate({ al });
    const ms = Date.now() - t0;
    const ok =
      id === "I18N-D93"
        ? r.picked === "en"
        : id === "I18N-D94"
          ? r.picked === "pt-BR"
          : r.status < 500 && r.picked !== null;
    check(id, name, ok && ms < 1500, `picked ${r.picked}, status ${r.status}, ${ms} ms`);
  }

  // ---- C: cabeçalhos de cache e Vary
  {
    const r = await get("/", { headers: { "accept-language": "pt-BR" } });
    check(
      "I18N-C01",
      "`/` responde 307 (não 301/308, que o navegador guardaria)",
      r.status === 307,
      `status ${r.status}`,
    );
    check("I18N-C02", "`/` é `no-store`", /no-store/i.test(r.cc), r.cc);
    check("I18N-C03", "`/` nunca é public nem s-maxage", !/public|s-maxage/i.test(r.cc), r.cc);
    check(
      "I18N-C04",
      "`/` tem Vary: Cookie e Accept-Language",
      /cookie/i.test(r.vary) && /accept-language/i.test(r.vary),
      r.vary,
    );
    if (COUNTRY_ON)
      check(
        "I18N-C05",
        `\`/\` tem Vary com o cabeçalho de país (${COUNTRY_HEADER})`,
        r.vary.toLowerCase().includes(COUNTRY_HEADER),
        r.vary,
      );
    else
      check(
        "I18N-C05",
        "sem a env, o Vary não cita cabeçalho de país",
        !r.vary.toLowerCase().includes(COUNTRY_HEADER),
        r.vary,
      );
  }
  for (const [id, path, cookie] of [
    ["I18N-C10", "/login", undefined],
    ["I18N-C11", "/login", "dino_locale=pt-BR"],
    ["I18N-C12", "/signup", "dino_locale=es"],
    ["I18N-C13", "/forgot-password", "dino_locale=es"],
    ["I18N-C14", "/reset-password", "dino_locale=pt-BR"],
  ]) {
    const r = await get(path, { cookie });
    check(
      id,
      `${path}${cookie ? " (com cookie)" : ""}: Cache-Control no-store (e private em PROD=1), nunca public/s-maxage`,
      ccPrivate(r.cc),
      `status ${r.status}, cc "${r.cc}" (PROD=${PROD ? 1 : 0})`,
    );
  }
  {
    const r = await get("/dashboard", { cookie: "dino_locale=pt-BR" });
    check(
      "I18N-C20",
      "/dashboard sem sessão → /login?next=/dashboard (nunca perde o next)",
      [302, 303, 307, 308].includes(r.status) &&
        /^\/login\?next=%2Fdashboard$|^\/login\?next=\/dashboard$/.test(r.locPath ?? ""),
      `status ${r.status} → ${r.locPath}`,
    );
    check(
      "I18N-C21",
      "/dashboard sem sessão não é cacheável publicamente",
      !/public|s-maxage/i.test(r.cc),
      r.cc,
    );
  }
  for (const seg of ["en", "es", "pt"]) {
    const r = await get(`/${seg}`);
    check(
      `I18N-C3${seg === "en" ? 0 : seg === "es" ? 1 : 2}`,
      `/${seg} responde 200 e não é private/no-store por engano`,
      r.status === 200,
      `status ${r.status}`,
    );
    info(
      `I18N-C3${seg === "en" ? 0 : seg === "es" ? 1 : 2}b`,
      `/${seg} Cache-Control`,
      `"${r.cc}" Vary "${r.vary}"`,
    );
  }

  // ---- P: páginas com prefixo (landing, FAQ, waitlist)
  for (const loc of LOCALES) {
    const seg = SEGMENT[loc];
    const r = await get(`/${seg}`);
    const txt = textOf(r.text);
    const id = (n) => `I18N-P${seg === "en" ? "1" : seg === "es" ? "2" : "3"}${n}`;
    check(
      id("0"),
      `/${seg}: 200 e html lang="${HTML_LANG[loc]}"`,
      r.status === 200 && r.lang === HTML_LANG[loc],
      `status ${r.status}, lang ${r.lang}`,
    );
    check(
      id("1"),
      `/${seg}: <title> no idioma`,
      titleTag(r.text) === T.title[loc],
      `title "${titleTag(r.text)}"`,
    );
    check(id("2"), `/${seg}: H1 no idioma`, txt.includes(T.hero1[loc]), "");
    check(id("3"), `/${seg}: seção "como funciona" no idioma`, txt.includes(T.howTitle[loc]), "");
    check(
      id("4"),
      `/${seg}: FAQ (#faq) no idioma`,
      txt.includes(T.faqTitle[loc]) && /id="faq"/.test(r.text),
      "",
    );
    check(id("5"), `/${seg}: rodapé no idioma`, txt.includes(T.footerCopy[loc]), "");
    check(
      id("6"),
      `/${seg}: frase do mascaramento fiel (campos de senha, e-mail e cartão)`,
      txt.includes(T.mask1[loc]) && r.text.includes(T.mask6[loc]),
      "",
    );
    check(
      id("7"),
      `/${seg}: âncoras (ids das seções) iguais nos 3 idiomas`,
      ["how-it-works", "checks", "evidence", "honesty", "faq"].every((a) =>
        new RegExp(`id="${a}"`).test(r.text),
      ),
      "",
    );
    if (loc !== "en") {
      const left = EN_LEFTOVERS.landing.filter((s) => hasWord(txt, s));
      check(
        id("8"),
        `/${seg}: sem sobra de inglês na landing`,
        left.length === 0,
        left.join(" | "),
      );
    }
    // rótulos do seletor: nome de cada idioma no próprio idioma, links simples sem JS
    // O seletor é um menu (DropdownMenu, JS no cliente): no HTML inicial só existe o botão com aria-label
    // "Language/Idioma" e o nome ou código do idioma atual. As 3 opções abertas ficam nos casos manuais (M-01..M-03).
    const label = { en: "Language", es: "Idioma", "pt-BR": "Idioma" }[loc];
    const triggers = (r.text.match(new RegExp(`aria-label="${label}"`, "g")) ?? []).length;
    check(
      id("9"),
      `/${seg}: botão do seletor com aria-label "${label}" (nav, menu mobile e rodapé)`,
      triggers >= 2,
      `${triggers} ocorrências`,
    );
    const shortCode = { en: "EN", es: "ES", "pt-BR": "PT" }[loc];
    const fullName = { en: "English", es: "Español", "pt-BR": "Português" }[loc];
    check(
      id("a"),
      `/${seg}: seletor mostra o idioma atual (${shortCode} no nav, ${fullName} no rodapé)`,
      txt.includes(shortCode) && txt.includes(fullName),
      "",
    );
    check(
      id("b"),
      `/${seg}: nenhuma bandeira (emoji de país) no seletor`,
      !/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(r.text),
      "",
    );
  }

  // ---- S: SEO (hreflang, canonical, og)
  for (const loc of LOCALES) {
    const seg = SEGMENT[loc];
    const r = await get(`/${seg}`);
    const alt = tags(r.text, "link").filter((a) => a.rel === "alternate" && a.hreflang);
    const map = Object.fromEntries(alt.map((a) => [a.hreflang, new URL(a.href, WEB).pathname]));
    const sid = (n) => `I18N-S${seg === "en" ? "1" : seg === "es" ? "2" : "3"}${n}`;
    check(
      sid("0"),
      `/${seg}: hreflang en, es, pt-BR e x-default`,
      ["en", "es", "pt-BR", "x-default"].every((k) => k in map),
      JSON.stringify(map),
    );
    check(
      sid("1"),
      `/${seg}: hreflang aponta para /en, /es, /pt e x-default para /`,
      map.en === "/en" && map.es === "/es" && map["pt-BR"] === "/pt" && map["x-default"] === "/",
      JSON.stringify(map),
    );
    check(
      sid("2"),
      `/${seg}: nenhum hreflang 'pt' solto (o código é pt-BR)`,
      !("pt" in map),
      JSON.stringify(Object.keys(map)),
    );
    const canon = tags(r.text, "link").find((a) => a.rel === "canonical");
    check(
      sid("3"),
      `/${seg}: canonical é a própria URL`,
      !!canon && new URL(canon.href, WEB).pathname === `/${seg}`,
      `canonical ${canon?.href}`,
    );
    check(
      sid("4"),
      `/${seg}: og:locale ${OG_LOCALE[loc]}`,
      meta(r.text, "og:locale")[0] === OG_LOCALE[loc],
      `og:locale ${meta(r.text, "og:locale")}`,
    );
    const altLoc = meta(r.text, "og:locale:alternate");
    check(
      sid("5"),
      `/${seg}: og:locale:alternate lista os outros idiomas`,
      LOCALES.filter((l) => l !== loc).every((l) => altLoc.includes(OG_LOCALE[l])),
      `alternates ${altLoc}`,
    );
    const og = meta(r.text, "og:image")[0];
    check(
      sid("6"),
      `/${seg}: og:image existe e responde 200 image/png`,
      !!og &&
        (await fetch(new URL(new URL(og, WEB).pathname, WEB))
          .then((x) => x.status === 200 && /image\/png/.test(x.headers.get("content-type") ?? ""))
          .catch(() => false)),
      `og:image ${og}`,
    );
    check(
      sid("7"),
      `/${seg}: og:image é a imagem do idioma (${OG_FILE[loc]})`,
      !!og && new URL(og, WEB).pathname === `/og/${OG_FILE[loc]}`,
      `og:image ${og} (enquanto a Marina não entregar, todas usam a imagem de marca: registre como pendência)`,
    );
    const ogAlt = meta(r.text, "og:image:alt")[0] ?? "";
    check(
      sid("8"),
      `/${seg}: og:image:alt no idioma`,
      loc === "en"
        ? ogAlt.startsWith("Dino, a green dinosaur")
        : loc === "es"
          ? ogAlt.startsWith("Dino, una mascota")
          : ogAlt.startsWith("Dino, um mascote"),
      `alt "${ogAlt.slice(0, 40)}"`,
    );
    const desc = meta(r.text, "description")[0] ?? "";
    check(
      sid("9"),
      `/${seg}: meta description no idioma`,
      loc === "en"
        ? desc.startsWith("Paste your app's URL")
        : loc === "es"
          ? desc.startsWith("Pega la URL")
          : desc.startsWith("Cole a URL"),
      `desc "${desc.slice(0, 40)}"`,
    );
  }
  {
    const r = await get("/sitemap.xml");
    if (r.status === 200) {
      const locs = [...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
      check(
        "I18N-S40",
        "sitemap lista /en, /es, /pt e /{locale}/waitlist, sem '/' nem rotas logadas",
        ["/en", "/es", "/pt"].every((p) => locs.includes(p)) &&
          !locs.some((p) => /^\/(dashboard|projects|scans|login|signup)/.test(p)),
        locs.join(","),
      );
      check(
        "I18N-S41",
        "sitemap com xhtml:link alternate para os 3 idiomas",
        /hreflang="pt-BR"/.test(r.text),
        "",
      );
    } else
      info("I18N-S40", "sitemap.xml não existe", `status ${r.status} (plano: só se já existir)`);
    const rb = await get("/robots.txt");
    info("I18N-S42", "robots.txt", `status ${rb.status}`);
  }

  // ---- R: rotas e prefixos
  {
    const r = await get("/xx");
    check("I18N-R01", "/xx → 404", r.status === 404, `status ${r.status}`);
    for (const [id, p] of [
      ["I18N-R02", "/pt-BR"],
      ["I18N-R03", "/PT"],
      ["I18N-R04", "/pt-br"],
      ["I18N-R05", "/fr"],
      ["I18N-R07", "/en/en"],
      ["I18N-R08", "/pt/pt/waitlist"],
    ]) {
      const x = await get(p);
      check(
        id,
        `${p} não vira página nem erro 500`,
        x.status === 404 || [301, 307, 308].includes(x.status),
        `status ${x.status} → ${x.locPath}`,
      );
    }
    // links do e-mail de aprovação (Marina, beta-e-lista.md §3): /pt/signup e /es/signup gravam o idioma e levam a /signup
    for (const [id, seg, loc] of [
      ["I18N-R13", "pt", "pt-BR"],
      ["I18N-R14", "es", "es"],
    ]) {
      const r = await get(`/${seg}/signup`);
      const ck = r.setCookie.find((c) => c.startsWith("dino_locale="));
      check(
        id,
        `/${seg}/signup → 308 para /signup com cookie ${loc}`,
        r.status === 308 && r.locPath === "/signup" && ck?.split(";")[0] === `dino_locale=${loc}`,
        `status ${r.status} → ${r.locPath}, cookie ${ck?.split(";")[0]}`,
      );
      const next = await get("/signup", { cookie: `dino_locale=${loc}` });
      check(
        `${id}b`,
        `/signup depois do 308 abre em ${HTML_LANG[loc]}`,
        next.status === 200 && next.lang === HTML_LANG[loc],
        `status ${next.status}, lang ${next.lang}`,
      );
    }
    for (const [id, seg] of [
      ["I18N-R15", "pt"],
      ["I18N-R16", "es"],
    ]) {
      const r = await get(`/${seg}`);
      check(
        id,
        `/${seg}#faq: a âncora #faq existe na página /${seg} (link do e-mail de aprovação)`,
        /id="faq"/.test(r.text),
        "",
      );
    }
    for (const [id, p] of [
      ["I18N-R10", "/pt/login"],
      ["I18N-R12", "/pt/forgot-password"],
    ]) {
      const x = await get(p);
      info(
        id,
        `${p} (rota de cookie com prefixo)`,
        `status ${x.status} → ${x.locPath} set-cookie ${x.setCookie.map((c) => c.split("=")[0]).join(",")}`,
      );
    }
    // prefixo em rota de cookie: grava cookie e manda para a rota sem prefixo (308), depois a checagem de login
    for (const loc of ["es", "pt-BR"]) {
      const seg = SEGMENT[loc];
      const r = await get(`/${seg}/dashboard`);
      const ck = r.setCookie.find((c) => c.startsWith("dino_locale="));
      check(
        `I18N-R2${seg === "es" ? "0" : "1"}`,
        `/${seg}/dashboard sem sessão → 308 para /dashboard e cookie ${loc}`,
        r.status === 308 &&
          r.locPath === "/dashboard" &&
          !!ck &&
          ck.split(";")[0] === `dino_locale=${loc}`,
        `status ${r.status} → ${r.locPath}, cookie ${ck?.split(";")[0]}`,
      );
      if (ck) {
        const flags = ck.toLowerCase();
        check(
          `I18N-R2${seg === "es" ? "2" : "3"}`,
          `/${seg}/dashboard: cookie Path=/, SameSite=Lax, 1 ano`,
          flags.includes("path=/") &&
            flags.includes("samesite=lax") &&
            /max-age=3153\d{4}|expires=/.test(flags),
          ck.replace(/dino_locale=[^;]*/, "dino_locale=…"),
        );
        info(
          `I18N-R2${seg === "es" ? "4" : "5"}`,
          `/${seg}/dashboard: flags do cookie`,
          `Secure=${flags.includes("secure")} HttpOnly=${flags.includes("httponly")} (Secure só em produção)`,
        );
      }
      const next = await get("/dashboard", { cookie: `dino_locale=${loc}` });
      check(
        `I18N-R2${seg === "es" ? "6" : "7"}`,
        `depois do 308, /dashboard sem sessão → /login?next=%2Fdashboard`,
        /^\/login\?next=(%2F|\/)dashboard$/.test(next.locPath ?? ""),
        `→ ${next.locPath}`,
      );
    }
    {
      const r = await get("/pt/dashboard?next=//evil.example", { cookie: undefined });
      check(
        "I18N-R30",
        "/pt/dashboard?next=//evil.example não leva para outro host",
        !/^(https?:)?\/\/(?!127\.0\.0\.1|localhost)/.test(r.location ?? ""),
        `→ ${r.location}`,
      );
      // segue a cadeia inteira: no fim, /login?next=... ou a página, nunca outro host
      let url = new URL("/pt/dashboard?next=//evil.example", WEB).href,
        hop = 0,
        jar = "";
      for (; hop < 6; hop++) {
        const h = await fetch(url, { redirect: "manual", headers: jar ? { cookie: jar } : {} });
        const c = h.headers
          .getSetCookie?.()
          .map((x) => x.split(";")[0])
          .join("; ");
        if (c) jar = c;
        const loc2 = h.headers.get("location");
        if (!loc2) break;
        url = new URL(loc2, url).href;
      }
      check(
        "I18N-R30b",
        "cadeia de redirects de /pt/dashboard?next=//evil.example termina no mesmo host, sem loop",
        new URL(url).host === new URL(WEB).host && hop < 6,
        `${hop} saltos, fim ${url}`,
      );
      const r2 = await get("/pt/projects/new?x=1");
      info(
        "I18N-R31",
        "/pt/projects/new?x=1 (a query é preservada?)",
        `status ${r2.status} → ${r2.locPath}`,
      );
    }
    // waitlist antigo e novo
    {
      const a = await get("/waitlist", { headers: { "accept-language": "pt-BR" } });
      check(
        "I18N-R40",
        "/waitlist antigo → 308 para /pt/waitlist (negociado)",
        a.status === 308 && a.locPath === "/pt/waitlist",
        `status ${a.status} → ${a.locPath}`,
      );
      const b = await get("/waitlist", {
        cookie: "dino_locale=es",
        headers: { "accept-language": "pt-BR" },
      });
      check(
        "I18N-R41",
        "/waitlist com cookie es → /es/waitlist (cookie vence)",
        b.status === 308 && b.locPath === "/es/waitlist",
        `status ${b.status} → ${b.locPath}`,
      );
      const c = await get("/waitlist");
      check(
        "I18N-R42",
        "/waitlist sem nada → /en/waitlist",
        c.status === 308 && c.locPath === "/en/waitlist",
        `status ${c.status} → ${c.locPath}`,
      );
      check(
        "I18N-R43",
        "o 308 do /waitlist não vai para cache compartilhado (muda por pessoa)",
        !/public|s-maxage|immutable/i.test(a.cc) && /no-store|private/i.test(a.cc),
        `cc "${a.cc}"`,
      );
    }
    // prefixo nunca é trocado à força (I-8)
    for (const [id, name, path, opt, want] of [
      [
        "I18N-R50",
        "/pt com cookie en, Accept-Language en e país US continua em pt",
        "/pt",
        { cookie: "dino_locale=en", headers: { "accept-language": "en", [COUNTRY_HEADER]: "US" } },
        "pt-BR",
      ],
      [
        "I18N-R51",
        "/es com cookie pt-BR continua em es",
        "/es",
        { cookie: "dino_locale=pt-BR" },
        "es",
      ],
      [
        "I18N-R52",
        "/en com cookie es e país BR continua em en",
        "/en",
        { cookie: "dino_locale=es", headers: { [COUNTRY_HEADER]: "BR" } },
        "en",
      ],
      [
        "I18N-R53",
        "/pt/waitlist com cookie en continua em pt",
        "/pt/waitlist",
        { cookie: "dino_locale=en" },
        "pt-BR",
      ],
    ]) {
      const r = await get(path, opt);
      check(
        id,
        name,
        r.status === 200 && r.lang === HTML_LANG[want],
        `status ${r.status}, lang ${r.lang}, → ${r.locPath}`,
      );
    }
  }

  // ---- W: waitlist e telas de auth por idioma (rewrite pelo cookie)
  for (const loc of LOCALES) {
    const seg = SEGMENT[loc];
    const w = await get(`/${seg}/waitlist`);
    const wt = textOf(w.text);
    check(
      `I18N-W${seg}1`,
      `/${seg}/waitlist: 200, html lang, <title> e descrição no idioma`,
      w.status === 200 &&
        w.lang === HTML_LANG[loc] &&
        titleTag(w.text) === T.waitlistTitleTag[loc] &&
        wt.includes(T.waitlistDesc[loc]),
      `status ${w.status}, lang ${w.lang}, title "${titleTag(w.text)}"`,
    );
    check(
      `I18N-W${seg}2`,
      `/${seg}/waitlist: nota de privacidade no idioma`,
      wt.includes(T.waitlistPrivacy[loc]),
      "",
    );
    check(
      `I18N-W${seg}3`,
      `/${seg}/waitlist: honeypot continua invisível e sem texto`,
      /name="website"/.test(w.text),
      "",
    );
    if (loc !== "en")
      check(
        `I18N-W${seg}4`,
        `/${seg}/waitlist: sem sobra de inglês`,
        !EN_LEFTOVERS.auth.some((s) => hasWord(wt, s)),
        EN_LEFTOVERS.auth.filter((s) => hasWord(wt, s)).join(" | "),
      );
    for (const path of ["/login", "/signup", "/forgot-password", "/reset-password"]) {
      const r = await get(path, { cookie: `dino_locale=${loc}` });
      const id = `I18N-A${seg}${path.slice(1, 3)}`;
      const left = loc === "en" ? [] : EN_LEFTOVERS.auth.filter((s) => hasWord(textOf(r.text), s));
      check(
        id,
        `${path} com cookie ${loc}: html lang ${HTML_LANG[loc]} e sem sobra de inglês`,
        r.status === 200 && r.lang === HTML_LANG[loc] && left.length === 0,
        `status ${r.status}, lang ${r.lang}, sobras: ${left.join(" | ")}`,
      );
      const lbl = loc === "en" ? "Language" : "Idioma";
      const nm = { en: "English", es: "Español", "pt-BR": "Português" }[loc];
      const hasSel = r.text.includes(`aria-label="${lbl}"`) && textOf(r.text).includes(nm);
      check(
        `${id}s`,
        `${path} (${loc}): botão do seletor (aria-label "${lbl}") mostrando "${nm}"`,
        hasSel,
        "",
      );
    }
  }

  // ---- X: segurança (cookie <script>, XSS refletido, open redirect, rotas intocadas)
  {
    for (const v of [
      "<script>alert(1)</script>",
      "%3Cscript%3Ealert(1)%3C/script%3E",
      `"><img src=x onerror=alert(1)>`,
    ]) {
      for (const p of ["/login", "/en", "/waitlist"]) {
        const r = await get(p, { cookie: `dino_locale=${v}` });
        const body = r.text + r.setCookie.join("") + (r.location ?? "");
        check(
          `I18N-X0${results.length % 100}`,
          `cookie ${JSON.stringify(v.slice(0, 18))} em ${p}: nada refletido, sem 500`,
          r.status < 500 && !/alert\(1\)/.test(body) && !/onerror=alert/.test(body),
          `status ${r.status}`,
        );
      }
    }
    for (const q of ["lang=<script>", "locale=xx", "hl=pt"]) {
      const r = await get(`/login?${q}`);
      check(
        `I18N-X1${results.length % 100}`,
        `/login?${q} ignora o parâmetro (idioma só por cookie/negociação)`,
        r.status === 200 && r.lang === "en",
        `lang ${r.lang}`,
      );
    }
    // /api e /auth/callback intocados: idioma não muda resposta
    for (const p of [
      "/api/projects",
      "/api/scans",
      "/api/scans/00000000-0000-0000-0000-000000000000",
      "/auth/callback",
    ]) {
      const a = await get(p, { headers: { "accept-language": "pt-BR" }, cookie: "dino_locale=es" });
      const b = await get(p);
      check(
        `I18N-X2${results.length % 100}`,
        `${p}: idêntico com e sem idioma (nada de redirect nem texto traduzido)`,
        a.status === b.status &&
          a.locPath === b.locPath &&
          a.text === b.text &&
          !a.setCookie.some((c) => c.startsWith("dino_locale")),
        `${a.status}/${b.status} ${a.locPath}/${b.locPath}`,
      );
    }
    {
      const a = await get("/api/scans", {
        method: "POST",
        headers: { "content-type": "application/json", "accept-language": "pt-BR" },
        cookie: "dino_locale=es",
        body: "{}",
      });
      check(
        "I18N-X30",
        "POST /api/scans sem sessão: JSON com código estável, sem frase traduzida",
        a.status === 401 && /"code":"unauthenticated"/.test(a.text) && !/[ãçñ¿¡]/.test(a.text),
        `status ${a.status} ${a.text.slice(0, 80)}`,
      );
    }
    // seletor (Server Action de /login): sem `next`, sem open redirect, valor inválido nunca vira cookie
    const login = await get("/login", { cookie: "dino_locale=en" });
    const forms = [...login.text.matchAll(/<form\b[\s\S]*?<\/form>/g)].map((m) => m[0]);
    const form = forms.find(
      (f) => /name="\$ACTION/.test(f) && /name="(locale|lang|language)"/.test(f),
    );
    if (!form) {
      info(
        "I18N-X40",
        "seletor de /login: formulário Server Action com campo locale/lang/language não achado por HTML",
        "se o seletor for um menu com JS puro, valide só no navegador (grupo M) e ajuste este bloco ao nome real do campo",
      );
    } else {
      const fieldName = /name="(locale|lang|language)"/.exec(form)[1];
      const hidden = [
        ...form.matchAll(/<input type="hidden" name="(\$ACTION[^"]*)"(?: value="([^"]*)")?\/?>/g),
      ].map((m) => [m[1], (m[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&")]);
      const post = async (value, extra = {}, headers = {}) => {
        const fd = new FormData();
        for (const [k, v] of hidden) fd.append(k, v);
        fd.append(fieldName, value);
        for (const [k, v] of Object.entries(extra)) fd.append(k, v);
        return get("/login", { method: "POST", cookie: "dino_locale=en", body: fd, headers });
      };
      const ok = await post("es");
      check(
        "I18N-X41",
        "seletor com 'es' grava cookie dino_locale=es",
        ok.setCookie.some((c) => c.startsWith("dino_locale=es")),
        `status ${ok.status}`,
      );
      const evilVars = [
        { next: "https://evil.example" },
        { returnTo: "//evil.example" },
        { redirect: "https://evil.example" },
        { path: "https://evil.example" },
        { url: "//evil.example" },
      ];
      for (const extra of evilVars) {
        const r = await post("pt-BR", extra, { referer: "https://evil.example/", origin: WEB });
        check(
          `I18N-X4${results.length % 100}`,
          `seletor com campo ${Object.keys(extra)[0]}=evil: sem open redirect`,
          !/evil\.example/.test(r.location ?? "") && r.status < 500,
          `status ${r.status} → ${r.location}`,
        );
      }
      for (const bad of [
        "xx",
        "PT",
        "<script>",
        "",
        "pt",
        "en; Path=/; Domain=evil.example",
        "es\r\nSet-Cookie: a=b",
      ]) {
        const r = await post(bad);
        const set = r.setCookie.find((c) => c.startsWith("dino_locale="));
        check(
          `I18N-X5${results.length % 100}`,
          `seletor com valor ${JSON.stringify(bad.slice(0, 20))} não grava cookie inválido nem injeta cabeçalho`,
          r.status < 500 &&
            (!set || /^dino_locale=(en|es|pt-BR);/.test(set)) &&
            !r.setCookie.some((c) => /evil\.example|^a=b/.test(c)),
          `status ${r.status}, set ${set?.split(";")[0]}`,
        );
      }
    }
  }
}

/* ================================================================== FASE db */
async function phaseDb() {
  const cols = sql(
    `select table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') from information_schema.columns where table_schema='public' and column_name in ('locale','authorization_locale') order by 1`,
  )
    .split("\n")
    .filter(Boolean);
  const has = (n) => cols.find((c) => c.startsWith(n));
  check(
    "I18N-B01",
    "scans.locale existe, text, not null, default 'en'",
    /scans\.locale:text:NO:'en'/.test(has("scans.locale") ?? ""),
    has("scans.locale") ??
      "ausente (a migration da Júlia, feat/i18n-db, está aplicada com `migration up`?)",
  );
  check(
    "I18N-B02",
    "projects.authorization_locale existe e é text",
    /projects\.authorization_locale:text/.test(has("projects.authorization_locale") ?? ""),
    has("projects.authorization_locale") ?? "ausente",
  );
  info(
    "I18N-B03",
    "projects.authorization_locale: nulo e default",
    has("projects.authorization_locale") ?? "",
  );
  info("I18N-B04", "waitlist.locale (opcional)", has("waitlist.locale") ?? "não existe");

  if (has("scans.locale")) {
    const uid = await adminCreateUser(`${PREFIX}db.${RUN}@example.test`);
    try {
      const proj = (loc) =>
        `insert into public.projects (user_id,name,base_url,authorization_statement_version${loc === undefined ? "" : ",authorization_locale"}) values ('${uid}','${PREFIX}p','https://example.com','v1'${loc === undefined ? "" : `,${loc}`}) returning id`;
      for (const [id, v, okExpected] of [
        ["I18N-B10", "'en'", true],
        ["I18N-B11", "'es'", true],
        ["I18N-B12", "'pt-BR'", true],
        ["I18N-B13", "'pt'", false],
        ["I18N-B14", "'PT-BR'", false],
        ["I18N-B15", "'fr'", false],
        ["I18N-B16", "''", false],
        ["I18N-B17", "'<script>'", false],
        ["I18N-B18", "'en '", false],
        ["I18N-B19", "'pt_BR'", false],
      ]) {
        let ok;
        try {
          sql(proj(v));
          ok = true;
        } catch {
          ok = false;
        }
        check(
          id,
          `projects.authorization_locale = ${v} ${okExpected ? "aceito" : "recusado pelo check"}`,
          ok === okExpected,
          `aceito=${ok}`,
        );
      }
      let nullOk;
      try {
        sql(proj("null"));
        nullOk = true;
      } catch {
        nullOk = false;
      }
      info(
        "I18N-B20",
        "projects.authorization_locale = null",
        nullOk ? "aceito (projeto antigo)" : "recusado (not null)",
      );
      const pid = sql(proj("'en'").replace("returning id", "returning id")).split("\n")[0];
      for (const [id, v, okExpected] of [
        ["I18N-B30", "'es'", true],
        ["I18N-B31", "'pt-BR'", true],
        ["I18N-B32", "'pt'", false],
        ["I18N-B33", "'xx'", false],
        ["I18N-B34", "null", false],
        ["I18N-B35", "''", false],
      ]) {
        let ok;
        try {
          sql(
            `insert into public.scans (project_id,user_id,target_url,status,locale) values ('${pid}','${uid}','https://example.com','cancelled',${v}) returning id`,
          );
          ok = true;
        } catch {
          ok = false;
        }
        check(
          id,
          `scans.locale = ${v} ${okExpected ? "aceito" : "recusado"}`,
          ok === okExpected,
          `aceito=${ok}`,
        );
      }
      const def = sql(
        `insert into public.scans (project_id,user_id,target_url,status) values ('${pid}','${uid}','https://example.com','cancelled') returning locale`,
      ).split("\n")[0];
      check("I18N-B36", "scan sem locale fica 'en'", def === "en", def);

      // anon e authenticated não mudam o locale de scan de outro nem escrevem fora do check (RLS/grants continuam valendo)
      const grants = sql(
        `select grantee||':'||privilege_type from information_schema.column_privileges where table_schema='public' and table_name='scans' and column_name='locale' and grantee in ('anon','authenticated') order by 1`,
      );
      info(
        "I18N-B40",
        "grants da coluna scans.locale para anon/authenticated",
        grants || "nenhum (esperado: só leitura via select da tabela)",
      );
      const upd = sql(
        `select has_column_privilege('authenticated','public.scans','locale','UPDATE')`,
      );
      check(
        "I18N-B41",
        "authenticated NÃO pode dar UPDATE em scans.locale",
        upd === "f",
        `update=${upd}`,
      );
      const insP = sql(
        `select has_column_privilege('authenticated','public.projects','authorization_locale','INSERT')`,
      );
      info(
        "I18N-B42",
        "authenticated pode inserir projects.authorization_locale (pelo RLS/API) ?",
        `insert=${insP}`,
      );

      // sweep: worker_lost com o texto novo (em inglês, só para log e suporte)
      const sid = sql(
        `insert into public.scans (project_id,user_id,target_url,status,attempts,lease_expires_at,locked_by,started_at) values ('${pid}','${uid}','https://example.com','running',3,now() - interval '10 minutes','qa-i18n',now() - interval '20 minutes') returning id`,
      ).split("\n")[0];
      sql("select public.sweep_stale_scans()");
      const row = sql(
        `select status||'|'||coalesce(error_code,'')||'|'||coalesce(error_message,'') from public.scans where id='${sid}'`,
      );
      check(
        "I18N-B50",
        "sweep: worker_lost grava o texto novo em inglês",
        row === `failed|worker_lost|${WORKER_LOST_DB_TEXT}`,
        row,
      );
      check(
        "I18N-B51",
        "sweep: o texto antigo ('worker') não sobra",
        !row.includes("worker that was running") && !/\bworker\b/i.test(row.split("|")[2] ?? ""),
        row,
      );
      sql(`delete from public.scans where project_id='${pid}'`);
    } finally {
      sql(`delete from public.projects where name like '${PREFIX}%'`);
      await adminDeleteUser(uid);
    }
    // sweep em scan cancelado nunca vira worker_lost
  }

  // paridade com o pacote compartilhado: o inglês da web é a mesma frase do banco
  const root = process.cwd();
  const sharedPath = `${root}/packages/shared/src/scan-errors.ts`;
  const enPath = `${root}/apps/web/messages/en.json`;
  if (existsSync(sharedPath)) {
    const shared = readFileSync(sharedPath, "utf8");
    check(
      "I18N-B60",
      "@dino/shared: worker_lost com o texto novo",
      shared.includes(WORKER_LOST_DB_TEXT) && !shared.includes(WORKER_LOST_OLD_TEXT),
      "",
    );
    const sweepNew = execSync(
      `grep -rl "${WORKER_LOST_DB_TEXT.replace(/'/g, "''")}" supabase/migrations | head -3`,
      { encoding: "utf8" },
    ).trim();
    check(
      "I18N-B61",
      "há migration nova do sweep com o texto novo (regra da 20261215001100)",
      sweepNew.length > 0,
      "nenhuma migration contém a frase nova",
    );
    if (existsSync(enPath)) {
      const en = JSON.parse(readFileSync(enPath, "utf8"));
      const map = en?.errors?.scan;
      check(
        "I18N-B62",
        "en.json tem errors.scan.<code> para os 5 códigos",
        !!map && Object.keys(SCAN_REASON).every((c) => typeof map[c] === "string"),
        JSON.stringify(Object.keys(map ?? {})),
      );
      for (const c of Object.keys(SCAN_REASON)) {
        const inShared = new RegExp(`${c}:\\s*"((?:[^"\\\\]|\\\\.)*)"`)
          .exec(shared)?.[1]
          ?.replace(/\\'/g, "'");
        check(
          `I18N-B63-${c}`,
          `en.json errors.scan.${c} = SCAN_ERROR_MESSAGES.${c}`,
          map?.[c] === inShared && inShared === SCAN_REASON[c].en,
          `json "${map?.[c]}" shared "${inShared}"`,
        );
      }
      const flat = (o, p = "") =>
        Object.entries(o).flatMap(([k, v]) =>
          typeof v === "object" && v ? flat(v, `${p}${k}.`) : [`${p}${k}`],
        );
      const keysEn = new Set(flat(en));
      for (const loc of ["es", "pt-BR"]) {
        const file = `${root}/apps/web/messages/${loc}.json`;
        if (!existsSync(file)) {
          check(`I18N-B7-${loc}`, `messages/${loc}.json existe`, false, "ausente");
          continue;
        }
        const other = JSON.parse(readFileSync(file, "utf8"));
        const keys = new Set(flat(other));
        const missing = [...keysEn].filter((k) => !keys.has(k));
        const extra = [...keys].filter((k) => !keysEn.has(k));
        check(
          `I18N-B7-${loc}`,
          `${loc}.json tem as mesmas chaves do en.json`,
          missing.length === 0 && extra.length === 0,
          `faltam ${missing.slice(0, 5)}, sobram ${extra.slice(0, 5)}`,
        );
        const same = [...keysEn].filter(
          (k) =>
            k.split(".").reduce((o, p) => o?.[p], en) ===
              k.split(".").reduce((o, p) => o?.[p], other) &&
            /[a-z]{4,}/i.test(String(k.split(".").reduce((o, p) => o?.[p], en))),
        );
        info(
          `I18N-B8-${loc}`,
          `chaves com valor idêntico ao inglês em ${loc} (conferir se são nomes/marcas)`,
          `${same.length}: ${same.slice(0, 12).join(", ")}`,
        );
        const [ec, oc] = [
          JSON.stringify(en).match(/\{[a-zA-Z]+/g)?.length ?? 0,
          JSON.stringify(other).match(/\{[a-zA-Z]+/g)?.length ?? 0,
        ];
        info(
          `I18N-B9-${loc}`,
          "quantidade de argumentos {x} (en vs idioma)",
          `en ${ec}, ${loc} ${oc}`,
        );
      }
    } else
      info(
        "I18N-B62",
        "apps/web/messages/en.json ainda não existe",
        "rode de novo na branch feat/i18n",
      );
  }
}

/* ================================================================== FASE app */
async function phaseApp() {
  const email = `${PREFIX}app.${RUN}@example.test`;
  const uid = await adminCreateUser(email);
  const poison = (what) => `RAWDB-${what}-NEVER-ON-SCREEN`;
  try {
    const hasLocale =
      sql(
        `select count(*) from information_schema.columns where table_name='scans' and column_name='locale'`,
      ) === "1";
    const ses = await sessionCookie(email);
    const pid = sql(
      `insert into public.projects (user_id,name,base_url,authorization_statement_version) values ('${uid}','Meu Projeto QA ${RUN}','https://example.com','v1') returning id`,
    ).split("\n")[0];
    const ins = (status, extra = "") =>
      sql(
        `insert into public.scans (project_id,user_id,target_url,status${hasLocale ? ",locale" : ""}${extra ? `,${extra.split("|")[0]}` : ""}) values ('${pid}','${uid}','https://example.com','${status}'${hasLocale ? ",'en'" : ""}${extra ? `,${extra.split("|")[1]}` : ""}) returning id`,
      ).split("\n")[0];

    // um scan falho por código, com texto de banco ENVENENADO: a tela nunca pode mostrar esse texto
    const failedScans = {};
    for (const code of Object.keys(SCAN_REASON)) {
      failedScans[code] = ins("failed", `error_code,error_message|'${code}','${poison(code)}'`);
    }
    // código nulo e código desconhecido não existe pelo check; simula código nulo
    failedScans.__null = ins("failed", `error_message|'${poison("null")}'`);
    const cancelled = ins("cancelled");
    // concluído com test_case de carga inicial: observed/expected/name envenenados + evidência estruturada
    const done = ins(
      "completed",
      `summary,started_at,finished_at|'${JSON.stringify({
        checks_run: 5,
        checks_skipped: [
          { check: "auth", reason: poison("skipreason") },
          { check: "form", reason: "x" },
        ],
        viewports: ["desktop"],
        duration_ms: 134000,
        blocked_requests: 0,
      })}'::jsonb,now() - interval '1 hour',now() - interval '1 hour' + interval '134 seconds'`,
    );
    const ev = (extra) =>
      JSON.stringify({
        final_url: "https://example.com/",
        http_status: 200,
        redirect_chain: [],
        timing_ms: { domcontentloaded: 100, load: 200 },
        page_title: "Example",
        console: [],
        page_errors: [],
        failed_requests: [],
        error_responses: [],
        truncated: {
          console: false,
          page_errors: false,
          failed_requests: false,
          error_responses: false,
        },
        artifact_ids: [],
        blocked_by_policy: false,
        inconclusive_reason: null,
        ...extra,
      });
    sql(
      `insert into public.test_cases (scan_id,user_id,category,name,status,expected,observed,evidence) values ('${done}','${uid}','navigation','${poison("name")}','passed','${poison("expected")}','${poison("observed")}','${ev({})}'::jsonb)`,
    );
    // um scan concluído por motivo inconclusivo (cada um com observed envenenado)
    const reasons = [
      "dns_not_found",
      "connection_refused",
      "connection_reset",
      "connection_timeout",
      "tls_error",
      "navigation_timeout",
      "too_many_redirects",
      "empty_response",
      "blocked_by_policy",
      "tunnel_failed",
      "denial_log_incomplete",
      "page_crashed",
      "request_limit",
      "navigation_failed",
    ];
    const inconclusive = {};
    for (const reason of reasons) {
      const s = ins("completed");
      sql(
        `insert into public.test_cases (scan_id,user_id,category,name,status,expected,observed,evidence) values ('${s}','${uid}','navigation','${poison("name-" + reason)}','inconclusive','${poison("expected")}','${poison("observed-" + reason)}','${ev({ http_status: null, final_url: null, inconclusive_reason: reason, blocked_by_policy: reason === "blocked_by_policy" })}'::jsonb)`,
      );
      inconclusive[reason] = s;
    }
    if (KEEP) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(
        "/tmp/i18n-seed.json",
        JSON.stringify(
          {
            email,
            password: PASSWORD,
            project: pid,
            done,
            cancelled,
            failed: failedScans,
            inconclusive,
          },
          null,
          1,
        ),
      );
      console.log(
        "KEEP=1: usuário de teste mantido; ids em /tmp/i18n-seed.json (rode PHASE=clean no fim)",
      );
    }
    const redirects = ins("completed");
    sql(
      `insert into public.test_cases (scan_id,user_id,category,name,status,expected,observed,evidence) values ('${redirects}','${uid}','navigation','${poison("name-r")}','failed','${poison("expected")}','${poison("observed-r")}','${ev(
        {
          http_status: 500,
          redirect_chain: [
            { status: 301, url: "https://example.com/a" },
            { status: 302, url: "https://example.com/b" },
            { status: 302, url: "https://example.com/c" },
          ],
        },
      )}'::jsonb)`,
    );

    const pages = (loc) => {
      const c = withLocale(ses, loc);
      return c;
    };
    for (const loc of LOCALES) {
      const c = pages(loc);
      const L = HTML_LANG[loc];
      const tid = (n) => `I18N-${loc === "en" ? "E" : loc === "es" ? "S" : "P"}${n}`;
      // telas do app: html lang, sem sobra de inglês (es e pt), seletor no menu
      const screens = [
        ["dashboard", "/dashboard"],
        ["novo projeto", "/projects/new"],
        ["projeto", `/projects/${pid}`],
        ["404 do app", "/projects/00000000-0000-0000-0000-000000000000"],
        ["scan cancelado", `/scans/${cancelled}`],
        ["relatório", `/scans/${done}`],
      ];
      for (const [name, path] of screens) {
        const r = await get(path, { cookie: c });
        const txt = textOf(r.text);
        const left =
          loc === "en"
            ? []
            : EN_LEFTOVERS.app.filter(
                (s) => hasWord(txt, s) && !(s === "checks" && /Meu Projeto/.test(s)),
              );
        check(
          tid(`1-${name}`),
          `[${loc}] ${name}: 200/404 esperado, html lang ${L}, cache private/no-store, sem sobra de inglês`,
          [200, 404].includes(r.status) && r.lang === L && ccPrivate(r.cc) && left.length === 0,
          `status ${r.status}, lang ${r.lang}, cc "${r.cc}", sobras: ${left.join(" | ")}`,
        );
        check(
          tid(`2-${name}`),
          `[${loc}] ${name}: o texto envenenado do banco nunca aparece`,
          !/RAWDB-/.test(r.text),
          (r.text.match(/RAWDB-[A-Za-z0-9-]+/g) ?? []).join(", "),
        );
        if (name === "dashboard" || name === "projeto") {
          const okm =
            ["English", "Español", "Português"].every((n) => txt.includes(n)) ||
            /Language|Idioma|Tema/.test(txt);
          (okm ? check : info)(
            tid(`3-${name}`),
            `[${loc}] ${name}: seletor de idioma no menu do usuário`,
            okm,
            okm ? "" : "menu da conta fica fechado no HTML inicial; conferido no navegador (M-05)",
          );
        }
      }
      // falhas por código
      for (const code of Object.keys(SCAN_REASON)) {
        const r = await get(`/scans/${failedScans[code]}`, { cookie: c });
        const txt = textOf(r.text);
        check(
          tid(`4-${code}`),
          `[${loc}] falha ${code}: título, motivo, frase de apoio e rodapé no idioma`,
          r.status === 200 &&
            txt.includes(T.failedTitle[loc]) &&
            txt.includes(SCAN_REASON[code][loc]) &&
            txt.includes(SCAN_SUPPORT[code][loc]) &&
            txt.includes(T.failedFootnote[loc]),
          `status ${r.status}; título ${txt.includes(T.failedTitle[loc])}, motivo ${txt.includes(SCAN_REASON[code][loc])}, apoio ${txt.includes(SCAN_SUPPORT[code][loc])}, rodapé ${txt.includes(T.failedFootnote[loc])}`,
        );
        check(
          tid(`5-${code}`),
          `[${loc}] falha ${code}: texto do banco (${poison(code).slice(0, 14)}…) não aparece`,
          !txt.includes(poison(code)) && !/RAWDB-/.test(r.text),
          "",
        );
        if (NO_RETRY.includes(code))
          check(
            tid(`6-${code}`),
            `[${loc}] falha ${code}: sem botão "${T.tryAgain[loc]}", com "${T.backToProject[loc]}"`,
            !txt.includes(T.tryAgain[loc]) && txt.includes(T.backToProject[loc]),
            `tryAgain ${txt.includes(T.tryAgain[loc])}, back ${txt.includes(T.backToProject[loc])}`,
          );
        else
          check(
            tid(`6-${code}`),
            `[${loc}] falha ${code}: mantém "${T.tryAgain[loc]}" e "${T.backToProject[loc]}"`,
            txt.includes(T.tryAgain[loc]) && txt.includes(T.backToProject[loc]),
            "",
          );
        // frase de apoio errada (a que culpa o Dino) NÃO pode aparecer nos códigos de endereço
        if (NO_RETRY.includes(code))
          check(
            tid(`7-${code}`),
            `[${loc}] falha ${code}: não diz que o problema foi do Dino`,
            !txt.includes(SUPPORT_OURS_ALL[loc]),
            "",
          );
        if (loc !== "en")
          check(
            tid(`8-${code}`),
            `[${loc}] falha ${code}: sem o motivo em inglês`,
            !txt.includes(SCAN_REASON[code].en) && !txt.includes(SCAN_SUPPORT[code].en),
            "",
          );
      }
      {
        const r = await get(`/scans/${failedScans.__null}`, { cookie: c });
        const txt = textOf(r.text);
        check(
          tid("4-null"),
          `[${loc}] falha com error_code nulo cai em internal_error no idioma`,
          txt.includes(SCAN_REASON.internal_error[loc]) && !/RAWDB-/.test(r.text),
          "",
        );
      }
      // inconclusivos: nenhum texto de banco, texto no idioma, sem "falhou" (é "não deu para testar")
      for (const reason of reasons) {
        const r = await get(`/scans/${inconclusive[reason]}`, { cookie: c });
        const txt = textOf(r.text);
        const left =
          loc === "en"
            ? []
            : [
                "The server refused",
                "couldn't find this site's address",
                "took too long",
                "redirected too many times",
                "The page crashed",
              ].filter((s) => txt.includes(s));
        check(
          tid(`9-${reason}`),
          `[${loc}] inconclusivo ${reason}: sem texto do banco, sem inglês solto, 200`,
          r.status === 200 && !/RAWDB-/.test(r.text) && left.length === 0,
          `status ${r.status}, sobras ${left.join(" | ")}, envenenado ${(r.text.match(/RAWDB-[A-Za-z0-9-]+/g) ?? []).join(",")}`,
        );
      }
      {
        const r = await get(`/scans/${redirects}`, { cookie: c });
        const txt = textOf(r.text);
        check(
          tid("a-plural"),
          `[${loc}] relatório com 3 redirecionamentos e HTTP 500: sem texto do banco e sem inglês solto`,
          !/RAWDB-/.test(r.text) &&
            (loc === "en" || !/redirect(ed)? (3|three) times|3 redirects/i.test(txt)),
          "",
        );
      }
      {
        const r = await get(`/scans/${done}`, { cookie: c });
        check(
          tid("b-skip"),
          `[${loc}] "não testado": motivo do banco (checks_skipped[].reason) não aparece`,
          !r.text.includes(poison("skipreason")),
          "",
        );
      }
      // formatos: datas e duração pelo Intl do idioma
      {
        const r = await get(`/scans/${done}`, { cookie: c });
        const txt = textOf(r.text);
        const dur = loc === "en" ? /2m 14s/ : /2 min 14 s/;
        check(
          tid("c-duracao"),
          `[${loc}] duração 134 s no formato do idioma (${loc === "en" ? "2m 14s" : "2 min 14 s"})`,
          dur.test(txt),
          `trecho: ${(txt.match(/\d+ ?m(in)? \d+ ?s/) ?? ["(não achei)"])[0]}`,
        );
        const mon = {
          en: /\b(Dec|Jan)\b/,
          es: /\b(dic\.?|ene\.?)\b|\bde (diciembre|dic)/i,
          "pt-BR": /\bde (dez|jan)\.?\b|\bdez\b/i,
        }[loc];
        info(
          tid("d-data"),
          `[${loc}] formato de data no relatório (esperado: ${loc === "en" ? "Dec 15" : loc === "es" ? "15 dic." : "15 de dez."})`,
          `${mon.test(txt) ? "ok" : "não casou"}: "${(txt.match(/\b\d{1,2}[^ ]* (de )?[A-Za-zçé.]+ ?(de )?\d{0,4}/) ?? ["?"])[0]}"`,
        );
      }
    }

    // novo projeto: texto de autorização no idioma, nota de cortesia (es/pt) e rótulo
    for (const loc of LOCALES) {
      const r = await get("/projects/new", { cookie: pages(loc) });
      const txt = textOf(r.text);
      check(
        `I18N-AU-${loc}1`,
        `[${loc}] /projects/new: rótulo do checkbox de autorização no idioma`,
        txt.includes(T.authLabel[loc]),
        "",
      );
      if (T.authNoteCourtesy[loc]) {
        const okc =
          txt.includes(T.authNoteCourtesy[loc]) || /Ver en inglés|Ver em inglês/.test(txt);
        (okc ? check : info)(
          `I18N-AU-${loc}2`,
          `[${loc}] /projects/new: nota "tradução de cortesia, vale o inglês" (opção A)`,
          okc,
          okc
            ? ""
            : "texto jurídico fica dentro do popover (não vem no HTML inicial); conferido no navegador (M-13)",
        );
      } else
        check(
          `I18N-AU-${loc}2`,
          `[${loc}] /projects/new: sem nota de cortesia no inglês`,
          !/cortesía|cortesia/i.test(txt),
          "",
        );
    }

    // API grava o idioma: projeto e scan criados com cookie
    if (hasLocale) {
      for (const [loc, want] of [
        ["es", "es"],
        ["pt-BR", "pt-BR"],
        ["en", "en"],
      ]) {
        // authorization_locale vem no corpo (o formulário manda o idioma em que a pessoa leu o texto), não do cookie
        const body = JSON.stringify({
          name: `${PREFIX}api-${loc}`,
          url: "https://example.com",
          authorization: true,
          authorization_locale: want,
        });
        const r = await get("/api/projects", {
          method: "POST",
          cookie: pages(loc),
          headers: { "content-type": "application/json", origin: WEB },
          body,
        });
        const row = sql(
          `select coalesce(authorization_locale,'(nulo)') from public.projects where user_id='${uid}' and name='${PREFIX}api-${loc}'`,
        );
        check(
          `I18N-AL-${loc}`,
          `POST /api/projects com authorization_locale=${want} no corpo grava ${want}`,
          row === want,
          `status ${r.status}, banco "${row}"`,
        );
      }
      const bad = await get("/api/projects", {
        method: "POST",
        cookie: withLocale(ses, "xx"),
        headers: { "content-type": "application/json", origin: WEB, "accept-language": "pt-BR" },
        body: JSON.stringify({
          name: `${PREFIX}api-bad`,
          url: "https://example.com",
          authorization: true,
          authorization_locale: "xx",
        }),
      });
      const rowBad = sql(
        `select coalesce(authorization_locale,'(nulo)') from public.projects where user_id='${uid}' and name='${PREFIX}api-bad'`,
      );
      check(
        "I18N-AL-bad",
        "authorization_locale inválido ('xx') nunca vira linha no banco (400 invalid_request ou normalizado)",
        rowBad !== "xx" && bad.status < 500,
        `status ${bad.status}, banco "${rowBad || "(sem linha)"}"`,
      );
      const noLoc = await get("/api/projects", {
        method: "POST",
        cookie: pages("pt-BR"),
        headers: { "content-type": "application/json", origin: WEB },
        body: JSON.stringify({
          name: `${PREFIX}api-noloc`,
          url: "https://example.com",
          authorization: true,
        }),
      });
      info(
        "I18N-AL-omit",
        "authorization_locale omitido no corpo (cookie pt-BR)",
        `status ${noLoc.status}, banco "${sql(`select coalesce(authorization_locale,'(nulo)') from public.projects where user_id='${uid}' and name='${PREFIX}api-noloc'`) || "(sem linha)"}"`,
      );
      // sem cookie de idioma e sem authorization_locale: vale o idioma que a UI mostraria (país confiável → Accept-Language → en)
      if (COUNTRY_ON) {
        for (const [tag, country, al, want] of [
          ["br", "BR", "en", "pt-BR"],
          ["es", "ES", "en", "es"],
          ["us", "US", "pt-BR", "en"],
          ["none", undefined, "es", "es"],
        ]) {
          const hdr = { "content-type": "application/json", origin: WEB, "accept-language": al };
          if (country) hdr[COUNTRY_HEADER] = country;
          await get("/api/projects", {
            method: "POST",
            cookie: ses,
            headers: hdr,
            body: JSON.stringify({
              name: `${PREFIX}api-c-${tag}`,
              url: "https://example.com",
              authorization: true,
            }),
          });
          const rc = sql(
            `select coalesce(authorization_locale,'(nulo)') from public.projects where user_id='${uid}' and name='${PREFIX}api-c-${tag}'`,
          );
          check(
            `I18N-AL-c-${tag}`,
            `POST /api/projects sem cookie e sem authorization_locale (país ${country ?? "(sem)"}, Accept-Language ${al}) grava ${want}`,
            rc === want,
            `banco "${rc}"`,
          );
        }
        for (const [tag, country, al, want] of [
          ["br", "BR", "en", "pt-BR"],
          ["es", "ES", "en", "es"],
        ]) {
          sql(
            `update public.scans set status='cancelled' where user_id='${uid}' and status in ('queued','validating','running','analyzing')`,
          );
          sql(
            `update public.scan_usage set created_at = created_at - interval '3 days' where user_id='${uid}' and created_at > now() - interval '2 days'`,
          );
          const prc = sql(
            `select id from public.projects where user_id='${uid}' and name='${PREFIX}api-c-${tag}' limit 1`,
          );
          const hdr = {
            "content-type": "application/json",
            origin: WEB,
            "accept-language": al,
            [COUNTRY_HEADER]: country,
          };
          const sr2 = await get("/api/scans", {
            method: "POST",
            cookie: ses,
            headers: hdr,
            body: JSON.stringify({ project_id: prc }),
          });
          const sl2 = sql(
            `select coalesce(locale,'(nulo)') from public.scans where project_id='${prc}' order by created_at desc limit 1`,
          );
          check(
            `I18N-AL-scan-c-${tag}`,
            `POST /api/scans sem cookie (país ${country}, Accept-Language ${al}) grava scans.locale=${want}`,
            sl2 === want,
            `status ${sr2.status}, banco "${sl2}"`,
          );
        }
      }
      // scan: locale gravado a partir do cookie validado (limite diário permitindo)
      sql(
        `update public.scans set status='cancelled' where user_id='${uid}' and status in ('queued','validating','running','analyzing')`,
      );
      sql(
        `update public.scan_usage set created_at = created_at - interval '3 days' where user_id='${uid}'`,
      ); // os scans semeados (e o uso deles) não contam no limite diário
      const pr = sql(
        `select id from public.projects where user_id='${uid}' and name='${PREFIX}api-es' limit 1`,
      );
      if (pr) {
        const sr = await get("/api/scans", {
          method: "POST",
          cookie: pages("es"),
          headers: { "content-type": "application/json", origin: WEB },
          body: JSON.stringify({ project_id: pr }),
        });
        const sl = sql(
          `select coalesce(locale,'(nulo)') from public.scans where project_id='${pr}' order by created_at desc limit 1`,
        );
        check(
          "I18N-AL-scan",
          "POST /api/scans com cookie es grava scans.locale=es",
          sl === "es",
          `status ${sr.status}, banco "${sl}"`,
        );
      }
    } else
      info(
        "I18N-AL",
        "colunas locale ainda não existem",
        "rode depois que a migration da Júlia estiver aplicada",
      );
  } finally {
    // limpeza: só o que tem o prefixo (usuário apaga projetos, scans e casos em cascata)
    if (!KEEP) {
      sql(`delete from public.projects where user_id='${uid}'`);
      await adminDeleteUser(uid);
    }
  }
}

if (PHASE === "http") await phaseHttp();
else if (PHASE === "db") await phaseDb();
else if (PHASE === "app") await phaseApp();
else if (PHASE === "clean") {
  const ids = sql(`select id from auth.users where email like '${PREFIX}%@example.test'`)
    .split("\n")
    .filter(Boolean);
  for (const id of ids) {
    sql(`delete from public.projects where user_id='${id}'`);
    await adminDeleteUser(id);
  }
  console.log(`apagados ${ids.length} usuários de teste`);
} else {
  console.error(`PHASE desconhecida: ${PHASE}`);
  process.exit(2);
}
finish();
