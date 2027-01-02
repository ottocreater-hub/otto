"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  DESKTOP_NEXT_COOKIE,
  DESKTOP_SEEN_COOKIE,
  desktopAuthorizePath,
  desktopCallbackUrl,
  desktopCookie,
  desktopSeenCookie,
  parseDesktopRequest,
  type DesktopRequest,
} from "@/lib/auth/desktop";
import { createClient } from "@/lib/supabase/server";

export type DesktopState =
  | { status: "idle" }
  | { status: "ready"; url: string }
  | { status: "error"; code: "rate_limited" | "failed" };

function requestFrom(formData: FormData): DesktopRequest | null {
  return parseDesktopRequest(formData.get("state"), formData.get("code_challenge"));
}

/** Encerra só a sessão deste navegador e volta ao login, guardando o pedido do aplicativo. */
async function signInAgain(request: DesktopRequest): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const path = desktopAuthorizePath(request);
  const cookieStore = await cookies();
  cookieStore.set(DESKTOP_NEXT_COOKIE, path, desktopCookie());
  cookieStore.set(DESKTOP_SEEN_COOKIE, "1", desktopSeenCookie());
  redirect(`/login?next=${encodeURIComponent(path)}`);
}

/** O clique em "Entrar no aplicativo como …". É o único lugar que cria um código (POST, nunca GET). */
export async function authorizeDesktop(
  _prev: DesktopState,
  formData: FormData,
): Promise<DesktopState> {
  const request = requestFrom(formData);
  if (!request) return { status: "error", code: "failed" };

  const supabase = await createClient();
  const { data: current } = await supabase.auth.getUser();
  if (!current.user) return signInAgain(request);
  // O botão mostrava o e-mail de outra conta: a tela volta com o de agora e o clique é refeito.
  if (formData.get("account") !== current.user.id) redirect(desktopAuthorizePath(request));

  const { data, error } = await supabase.rpc("create_desktop_login_code", {
    p_challenge: request.challenge,
  });
  // 28000: a sessão deste navegador já não existe no Auth.
  if (error?.code === "28000") return signInAgain(request);
  if (error) return { status: "error", code: "failed" };

  const result = data as { status?: string; code?: string } | null;
  if (result?.status === "rate_limited") return { status: "error", code: "rate_limited" };
  if (result?.status !== "ok" || !result.code) return { status: "error", code: "failed" };

  const cookieStore = await cookies();
  cookieStore.delete(DESKTOP_NEXT_COOKIE);
  cookieStore.delete(DESKTOP_SEEN_COOKIE);
  return { status: "ready", url: desktopCallbackUrl(result.code, request.state) };
}

/** "Usar outra conta": POST, para um link de fora não conseguir deslogar ninguém. */
export async function switchAccount(formData: FormData): Promise<void> {
  const request = requestFrom(formData);
  if (!request) redirect("/today");
  await signInAgain(request);
}
