"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ForgotPasswordSchema,
  LoginSchema,
  ResetPasswordSchema,
  SignUpSchema,
} from "@dino/shared/schemas";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "@/lib/auth/paths";
import { AUTH_NEXT_COOKIE, PASSWORD_UPDATED_PATH } from "@/lib/auth/constants";
import { DESKTOP_NEXT_COOKIE, pendingDesktopPath } from "@/lib/auth/desktop";
import { isEmailDeliveryOn } from "@/lib/auth/email-delivery";
import { parseEmailLink } from "@/lib/auth/email-link";
import { firstFieldErrors, type FormCode, type FormState } from "@/lib/auth/form-state";
import { requestLocale } from "@/lib/auth/locale";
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

/** Pedido de login do aplicativo que ficou esperando a pessoa criar conta, confirmar o e-mail ou trocar a senha. */
async function pendingDesktop(): Promise<string | null> {
  const cookieStore = await cookies();
  return pendingDesktopPath(cookieStore.get(DESKTOP_NEXT_COOKIE)?.value);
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
  if (data.session) redirect((await pendingDesktop()) ?? DEFAULT_AFTER_LOGIN);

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
  redirect(next ? safeNextPath(next) : ((await pendingDesktop()) ?? DEFAULT_AFTER_LOGIN));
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
  cookieStore.set(AUTH_NEXT_COOKIE, "/reset-password", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/auth",
    maxAge: 15 * 60,
  });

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
  redirect((await pendingDesktop()) ?? DEFAULT_AFTER_LOGIN);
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

  redirect((await pendingDesktop()) ?? PASSWORD_UPDATED_PATH);
}

/** Encerra a sessão no servidor. O cliente faz a navegação completa para /login (ver LogoutButton). */
export async function logout(): Promise<void> {
  const supabase = await createClient();
  // Só esta sessão: sair no navegador não derruba o aplicativo, e o contrário também. Trocar a senha encerra as outras.
  await supabase.auth.signOut({ scope: "local" });
}
