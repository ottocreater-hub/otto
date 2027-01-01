// Entrar pelo provedor falso sem navegador, para testes automáticos. Só funciona contra o laboratório local.
//
//   const lab = labStatus();                       // de ./lab.mjs
//   const result = await signIn(lab, "github", { email: "a@example.test", verified: true });
//   result.session?.access_token  ou  result.error (os parâmetros com que o Auth voltou ao site)
import crypto from "node:crypto";

const SITE_CALLBACK = "http://localhost:3107/auth/callback";

async function follow(url, options) {
  const response = await fetch(url, { redirect: "manual", ...options });
  const location = response.headers.get("location");
  if (!location) throw new Error(`Esperava um redirecionamento, veio ${response.status}.`);
  return new URL(location, url);
}

export async function signIn(
  { url, publishable },
  provider,
  { email, verified = true, name, hd, secondEmail, secondVerified = true, account },
  { outcome = "ok", redirectTo = SITE_CALLBACK } = {},
) {
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("Só contra o laboratório local.");
  }
  const verifier = crypto.randomBytes(32).toString("base64url");
  const start = new URL(`${url}/auth/v1/authorize`);
  start.search = new URLSearchParams({
    provider,
    redirect_to: redirectTo,
    code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "s256",
  }).toString();
  const fake = await follow(start);

  const form = new URLSearchParams(fake.search);
  form.set("email", email);
  form.set("outcome", outcome);
  if (verified) form.set("verified", "on");
  if (name) form.set("name", name);
  if (hd) form.set("hd", hd);
  if (secondEmail) form.set("second_email", secondEmail);
  if (secondVerified) form.set("second_verified", "on");
  if (account) form.set("account", String(account));
  const callback = await follow(`${fake.origin}${fake.pathname}`, { method: "POST", body: form });
  const back = await follow(callback);

  const code = back.searchParams.get("code");
  if (!code) return { error: Object.fromEntries(back.searchParams) };
  const response = await fetch(`${url}/auth/v1/token?grant_type=pkce`, {
    method: "POST",
    headers: { apikey: publishable, "content-type": "application/json" },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  });
  const session = await response.json();
  return response.ok ? { session, user: session.user } : { error: session };
}
