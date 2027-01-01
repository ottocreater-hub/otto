"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ForgotPasswordSchema,
  LoginSchema,
  ResetPasswordSchema,
  SignUpSchema,
} from "@otto/shared/schemas";
import { parseAccountAccess, SESSION_GONE_CODE } from "@/lib/auth/access";
import {
  DEFAULT_AFTER_LOGIN,
  DESKTOP_EXPIRED_PATH,
  safeNextPath,
  SESSION_EXPIRED_PATH,
} from "@/lib/auth/paths";
import {
  AUTH_NEXT_COOKIE,
  authNextCookie,
  PASSWORD_CREATED_CLAUDE_PATH,
  PASSWORD_CREATED_PATH,
  PASSWORD_UPDATED_PATH,
} from "@/lib/auth/constants";
import {
  afterSignInPath,
  DESKTOP_NEXT_COOKIE,
  DESKTOP_SEEN_COOKIE,
  pendingDesktopPath,
} from "@/lib/auth/desktop";
import { isEmailDeliveryOn } from "@/lib/auth/email-delivery";
import { parseEmailLink } from "@/lib/auth/email-link";
import { firstFieldErrors, type FormCode, type FormState } from "@/lib/auth/form-state";
import { requestLocale } from "@/lib/auth/locale";
import { asSocialProvider, SOCIAL_COOKIE, socialCookie } from "@/lib/auth/social";
import { getSiteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function invalid(
  error: { issues: { path: PropertyKey[]; message: string }[] },
  email?: string,
): FormState {
  return {
    status: "error",
    fieldErrors: firstFieldErrors(error.issues),
    email,
  };
}

/**
 * Destino depois de entrar: o pedido do aplicativo que ficou esperando a pessoa criar conta, confirmar o e-mail ou
 * trocar a senha, ou o aviso de que ele venceu.
 */
async function afterSignIn(asked = "", fallback: string = DEFAULT_AFTER_LOGIN): Promise<string> {
  const cookieStore = await cookies();
  const destination = afterSignInPath(
    asked,
    pendingDesktopPath(cookieStore.get(DESKTOP_NEXT_COOKIE)?.value),
    Boolean(cookieStore.get(DESKTOP_SEEN_COOKIE)?.value),
    fallback,
  );
  // O aviso aparece uma vez.
  if (destination === DESKTOP_EXPIRED_PATH) {
    cookieStore.delete(DESKTOP_NEXT_COOKIE);
    cookieStore.delete(DESKTOP_SEEN_COOKIE);
  }
  return destination;
}

/** Um pedido de e-mail começa outro caminho: o erro dele não pode ser lido como o do Google. */
async function forgetSocial(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SOCIAL_COOKIE);
}

/** O botão "Continuar com o Google". A volta é sempre /auth/callback (PKCE, verificador em cookie). */
export async function signInWithProvider(formData: FormData): Promise<void> {
  const provider = asSocialProvider(formData.get("provider"));
  if (!provider) redirect("/login");

  const cookieStore = await cookies();
  // O endereço de volta é fixo: o destino vai no cookie. Antes, sai a sobra de um pedido de senha.
  cookieStore.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });
  const next = safeNextPath(text(formData, "next"), "");
  // O pedido do aplicativo não: ele já tem o próprio cookie, que vence junto com o prazo do aplicativo.
  if (next && !pendingDesktopPath(next)) cookieStore.set(AUTH_NEXT_COOKIE, next, authNextCookie());
  cookieStore.set(SOCIAL_COOKIE, provider, socialCookie());

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${getSiteUrl()}/auth/callback`,
      // Sem isto o Google entra direto na última conta, sem perguntar qual.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(`/login?error=social_failed&provider=${provider}`);
  redirect(data.url);
}

function isRateLimited(error: { status?: number; code?: string }): boolean {
  return (
    error.status === 429 ||
    error.code === "over_request_rate_limit" ||
    error.code === "over_email_send_rate_limit"
  );
}

/**
 * O gancho before_user_created recusa com `{ http_code: 403, message: "signup_not_allowed" }`. Mapeia pelo
 * status/código do erro, nunca pelo texto, que não é mostrado.
 */
function isBetaRefusal(error: { status?: number; code?: string }): boolean {
  return error.status === 403 || error.code === "signup_not_allowed";
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { email: text(formData, "email"), password: text(formData, "password") };
  const parsed = SignUpSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error, raw.email);

  await forgetSocial();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${getSiteUrl()}/auth/callback`,
      // Idioma do e-mail de confirmação e dos seguintes (templates do Auth leem `user_metadata.locale`).
      data: { locale: await requestLocale() },
    },
  });

  // Sem e-mail, "confira sua caixa de entrada" deixaria a pessoa esperando por nada: manda entrar.
  if (error?.code === "user_already_exists" && !(await isEmailDeliveryOn())) {
    return { status: "error", code: "signup_try_login", email: parsed.data.email };
  }
  // Com e-mail ligado, conta existente responde igual a um cadastro novo (não revela se ela existe).
  if (error && error.code !== "user_already_exists") {
    // Mensagem genérica: nunca diz se o e-mail já tem conta.
    const code: FormCode = isBetaRefusal(error)
      ? "beta_closed"
      : isRateLimited(error)
        ? "rate_limited"
        : "signup_failed";
    return { status: "error", code, email: parsed.data.email };
  }
  // Sessão na hora: confirmação de e-mail desligada, já entra.
  if (data.session) redirect(await afterSignIn());

  // Mesma resposta para e-mail novo e e-mail já cadastrado.
  return { status: "success", email: parsed.data.email };
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = { email: text(formData, "email"), password: text(formData, "password") };
  const parsed = LoginSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error, raw.email);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (isRateLimited(error)) {
      return { status: "error", code: "rate_limited", email: parsed.data.email };
    }
    if (error.code === "email_not_confirmed") {
      // O Supabase só devolve este erro depois de validar a senha, então não vaza se o e-mail existe.
      return { status: "error", code: "email_not_confirmed", email: parsed.data.email };
    }
    return { status: "error", code: "invalid_credentials", email: parsed.data.email };
  }

  const next = text(formData, "next");
  redirect(await afterSignIn(next));
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = { email: text(formData, "email") };
  const parsed = ForgotPasswordSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error, raw.email);
  if (!(await isEmailDeliveryOn())) {
    return { status: "error", code: "reset_unavailable", email: parsed.data.email };
  }

  await forgetSocial();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getSiteUrl()}/auth/callback`,
  });

  if (error) {
    // O Supabase não erra para e-mail desconhecido, então um erro aqui é falha real (ou limite de envio).
    return {
      status: "error",
      code: isRateLimited(error) ? "rate_limited" : "reset_email_failed",
      email: parsed.data.email,
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(AUTH_NEXT_COOKIE, "/reset-password", authNextCookie());

  return { status: "success", email: parsed.data.email };
}

/**
 * O botão "Continuar" da página /confirm. É o único lugar que consome o link do e-mail: por ser POST, antivírus e
 * pré-visualização (GET/HEAD) não gastam o link, e ninguém troca de conta só por abri-lo.
 */
export async function confirmEmailLink(_prev: FormState, formData: FormData): Promise<FormState> {
  const link = parseEmailLink(text(formData, "token_hash"), text(formData, "type"));
  if (!link) return { status: "error", code: "reset_link_invalid" };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: link.type, token_hash: link.tokenHash });
  if (error) {
    const invalidCode = link.type === "recovery" ? "reset_link_invalid" : "confirm_link_invalid";
    return { status: "error", code: isRateLimited(error) ? "rate_limited" : invalidCode };
  }

  const cookieStore = await cookies();
  cookieStore.delete({ name: AUTH_NEXT_COOKIE, path: "/auth" });
  if (link.type === "recovery") redirect("/reset-password");
  redirect(await afterSignIn());
}

/**
 * A sessão é do navegador inteiro: depois que o formulário de senha abriu, outra conta pode ter entrado em outra aba, e
 * a senha trocada seria a dela. `account` traz a conta que o abriu; vazia ou diferente de quem está logado, não serve.
 */
function isFormAccount(formData: FormData, userId: string): boolean {
  return text(formData, "account") === userId;
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = ResetPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { status: "error", code: "reset_link_invalid" };
  }
  if (!isFormAccount(formData, userData.user.id)) {
    return { status: "error", code: "account_changed" };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      status: "error",
      code: isRateLimited(error)
        ? "rate_limited"
        : error.code === "same_password"
          ? "same_password"
          : "generic",
    };
  }

  redirect(await afterSignIn("", PASSWORD_UPDATED_PATH));
}

/**
 * "Criar senha", para quem só entra com o Google. O Claude é consultado antes de salvar, porque a
 * primeira senha revoga as chaves dele.
 */
export async function createPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = ResetPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirmPassword: text(formData, "confirmPassword"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect(SESSION_EXPIRED_PATH);
  const account = await supabase.rpc("account_access");
  if (account.error?.code === SESSION_GONE_CODE) redirect(SESSION_EXPIRED_PATH);
  // Antes do `hasPassword`: quem entrou depois precisa saber que nada mudou, mesmo já tendo senha.
  if (!isFormAccount(formData, userData.user.id)) {
    return { status: "error", code: "account_changed" };
  }
  const access = parseAccountAccess(account.data);
  if (!access) return { status: "error", code: "generic" };
  // Esta tela só cria: quem já tem senha troca pelo "Esqueceu a senha?".
  if (access.hasPassword) redirect(DEFAULT_AFTER_LOGIN);

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { status: "error", code: isRateLimited(error) ? "rate_limited" : "generic" };
  }
  redirect(access.claudeConnected ? PASSWORD_CREATED_CLAUDE_PATH : PASSWORD_CREATED_PATH);
}

/** Encerra a sessão no servidor. O cliente faz a navegação completa para /login (ver useLogout). */
export async function logout(): Promise<void> {
  const supabase = await createClient();
  // Só esta sessão: sair no navegador não derruba o aplicativo, e o contrário também. Trocar a senha encerra as outras.
  await supabase.auth.signOut({ scope: "local" });
}
