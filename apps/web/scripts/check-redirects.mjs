// Guarda de integração contra loop de redirects. Uso (com `next start` rodando):
//   BASE_URL=http://localhost:3000 pnpm --filter web check:redirects
// Segue os redirects à mão, com cookies, e exige 200 em até 3 saltos. Não precisa de login:
// /dashboard sem sessão deve ir para /login?next=... e parar ali com 200.
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CASES = [
  ["/login", 1],
  ["/signup", 1],
  ["/forgot-password", 1],
  ["/reset-password", 1],
  ["/dashboard", 2],
];
const COOKIES = [undefined, "dino_locale=pt-BR", "dino_locale=es"];

let failed = false;
for (const [path, maxHops] of CASES) {
  for (const cookie of COOKIES) {
    let url = new URL(path, BASE);
    const seen = [];
    let status = 0;
    for (let i = 0; i < 6; i++) {
      seen.push(url.pathname + url.search);
      const res = await fetch(url, { redirect: "manual", headers: cookie ? { cookie } : {} });
      status = res.status;
      const next = res.headers.get("location");
      if (!next) break;
      url = new URL(next, url);
    }
    const ok = status === 200 && seen.length <= maxHops;
    if (!ok) failed = true;
    console.log(
      `${ok ? "ok  " : "FAIL"} ${cookie ?? "(sem cookie)"} ${seen.join(" -> ")} [${status}]`,
    );
  }
}
process.exit(failed ? 1 : 0);
