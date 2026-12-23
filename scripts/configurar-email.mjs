// Configura o e-mail do Otto em produção: SMTP do Resend, modelos, assuntos, limite de envios e a confirmação
// de e-mail no Auth do Supabase. Sem --aplicar só mostra o que mudaria. Nenhum segredo vai para a saída.
// Passo a passo em docs/deploy.md.
//
//   node scripts/configurar-email.mjs                      # ensaio
//   node scripts/configurar-email.mjs --aplicar            # grava (e liga a confirmação de e-mail)
//   node scripts/configurar-email.mjs --sem-confirmacao    # não mexe na confirmação (combina com --aplicar)
import { readFileSync } from "node:fs";

const PRODUCTION_REF = "mrjlgelcwwsdtkzbcohx";
const SITE_URL = "https://useotto.vercel.app";

class Failure extends Error {}

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

/** config.jsonc tem comentários e vírgulas sobrando; as strings (com `//` dentro) são preservadas. */
function parseJsonc(source) {
  const withoutComments = source.replace(
    /("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (_match, string) => string ?? "",
  );
  return JSON.parse(
    withoutComments.replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_match, string) => string ?? ""),
  );
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Failure(`Falta a variável de ambiente ${name}.`);
  return value;
}

/** Assunto e modelo saem do repositório, para produção e ambiente local usarem o mesmo texto. */
function emailTemplate(config, kind) {
  const template = config.auth.email.template[kind];
  return { subject: template.subject, content: read(template.content_path) };
}

function desiredSettings({ confirm }) {
  const resendKey = required("RESEND_API_KEY");
  if (!resendKey.startsWith("re_")) {
    throw new Failure("RESEND_API_KEY não parece uma chave do Resend (começa com re_).");
  }
  const sender = required("EMAIL_REMETENTE");
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(sender)) {
    throw new Failure("EMAIL_REMETENTE deve ser só o endereço, por exemplo ola@seudominio.com.");
  }
  const perHour = Number(process.env.EMAIL_LIMITE_POR_HORA ?? 30);
  if (!Number.isInteger(perHour) || perHour < 1 || perHour > 1000) {
    throw new Failure("EMAIL_LIMITE_POR_HORA deve ser um número inteiro de 1 a 1000.");
  }

  const config = parseJsonc(read("supabase/config.jsonc"));
  const confirmation = emailTemplate(config, "confirmation");
  const recovery = emailTemplate(config, "recovery");

  return {
    smtp_host: "smtp.resend.com",
    smtp_port: "465", // TLS desde o início; a API pede texto
    smtp_user: "resend",
    smtp_pass: resendKey,
    smtp_admin_email: sender,
    smtp_sender_name: process.env.EMAIL_REMETENTE_NOME?.trim() || "Otto",
    rate_limit_email_sent: perHour,
    mailer_subjects_confirmation: confirmation.subject,
    mailer_templates_confirmation_content: confirmation.content,
    mailer_subjects_recovery: recovery.subject,
    mailer_templates_recovery_content: recovery.content,
    // "Confirm email" ligado. É também o sinal que o site usa para saber que há envio de e-mail: desligado,
    // ele esconde a recuperação de senha.
    ...(confirm && { mailer_autoconfirm: false }),
  };
}

function describe(field, value) {
  if (value === null || value === undefined || value === "") return "(vazio)";
  if (field.endsWith("_content")) return `modelo HTML com ${String(value).length} caracteres`;
  const text = String(value);
  return text.length > 90 ? `${text.slice(0, 87)}...` : text;
}

function expectedSiteUrl() {
  return process.env.EMAIL_SITE_URL?.trim().replace(/\/+$/, "") || SITE_URL;
}

/** Avisa sobre o que o script não altera, mas quebra os links do e-mail se estiver errado. */
function warnings(current, siteUrl) {
  const list = [];
  const allowed = String(current.uri_allow_list ?? "")
    .split(",")
    .map((item) => item.trim());
  const callback = `${siteUrl}/auth/callback`;
  if (!allowed.some((item) => item === callback || item === `${siteUrl}/**`)) {
    list.push(`A lista de Redirect URLs não tem ${callback} (confira no painel do Supabase).`);
  }
  return list;
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--aplicar" && arg !== "--sem-confirmacao");
  if (unknown.length) {
    throw new Failure(
      `Opção desconhecida: ${unknown.join(" ")}. Só existem --aplicar e --sem-confirmacao.`,
    );
  }
  const apply = args.includes("--aplicar");
  const confirm = !args.includes("--sem-confirmacao");

  const desired = desiredSettings({ confirm });
  const accessToken = required("SUPABASE_ACCESS_TOKEN");
  const ref = process.env.SUPABASE_PROJECT_REF?.trim() || PRODUCTION_REF;
  if (!/^[a-z0-9]{20}$/.test(ref)) throw new Failure("SUPABASE_PROJECT_REF inválido.");

  const url = `https://api.supabase.com/v1/projects/${ref}/config/auth`;
  const redact = (text) =>
    text.replaceAll(desired.smtp_pass, "[oculto]").replaceAll(accessToken, "[oculto]");

  async function call(method, body) {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Failure(
        `O Supabase recusou (${method}, HTTP ${response.status}): ${redact(text).slice(0, 500)}`,
      );
    }
    return JSON.parse(text);
  }

  const current = await call("GET");

  console.log(`Projeto Supabase: ${ref}\n`);
  for (const [field, value] of Object.entries(desired)) {
    if (field === "mailer_autoconfirm") continue; // tem linha própria abaixo
    // A senha do SMTP nunca é mostrada, nem a atual nem a nova.
    if (field === "smtp_pass") {
      console.log("  smtp_pass: será gravada a chave do Resend (oculta)");
    } else if (String(current[field] ?? "") === String(value)) {
      console.log(`= ${field}: ${describe(field, value)}`);
    } else {
      console.log(`~ ${field}: ${describe(field, current[field])} -> ${describe(field, value)}`);
    }
  }
  const confirmationOff = current.mailer_autoconfirm === true;
  const plan = !confirmationOff ? "" : confirm ? " -> será LIGADA" : "";
  console.log(
    `\n${confirmationOff && confirm ? "~" : "="} Confirmação de e-mail no cadastro: ${confirmationOff ? "desligada" : "ligada"}${plan}`,
  );
  if (confirmationOff && !confirm) {
    console.log("ATENÇÃO: com ela desligada, o site mantém a recuperação de senha escondida.");
  }
  const siteUrl = expectedSiteUrl();
  const wrongSiteUrl = current.site_url !== siteUrl;
  if (wrongSiteUrl) {
    console.log(`ATENÇÃO: Site URL do Auth é "${current.site_url}", esperado "${siteUrl}".`);
  }
  for (const warning of warnings(current, siteUrl)) console.log(`ATENÇÃO: ${warning}`);

  if (!apply) {
    console.log(
      `\nEnsaio: nada foi alterado. Para gravar, rode de novo com --aplicar${confirm ? "" : " --sem-confirmacao"}.`,
    );
    return;
  }

  // O link de recuperação é montado com o Site URL: com o valor errado, ele levaria a outro endereço.
  if (wrongSiteUrl) {
    throw new Failure(
      "Nada foi gravado. Ajuste o Site URL no painel do Supabase (Authentication > URL Configuration) e rode de novo.",
    );
  }

  await call("PATCH", desired);
  const saved = await call("GET");
  const missed = Object.entries(desired)
    .filter(
      ([field, value]) => field !== "smtp_pass" && String(saved[field] ?? "") !== String(value),
    )
    .map(([field]) => field);
  if (missed.length) {
    throw new Failure(`Gravado, mas estes campos não ficaram como pedido: ${missed.join(", ")}.`);
  }
  console.log("\nGravado. Agora teste no site um cadastro novo e 'Esqueci a senha'.");
  if (confirmationOff && confirm) {
    console.log(
      "Se o e-mail não chegar, desligue 'Confirm email' no painel: sem ele ninguém novo consegue entrar.",
    );
  }
}

main().catch((error) => {
  // Só mensagens nossas ou o tipo do erro: a mensagem de um erro inesperado pode repetir dados enviados.
  console.error(error instanceof Failure ? error.message : `Falhou: ${error.name}.`);
  process.exitCode = 1;
});
