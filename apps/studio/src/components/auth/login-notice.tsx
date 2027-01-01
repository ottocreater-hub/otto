import { BetaClosedNotice } from "@/components/auth/beta-closed-notice";
import { LinkErrorNotice } from "@/components/auth/link-error-notice";
import { SocialNotice } from "@/components/auth/social-notice";
import { asSocialProvider } from "@/lib/auth/social";

const SOCIAL_REASONS = {
  social_cancelled: "cancelled",
  social_refused: "refused",
  social_failed: "failed",
} as const;

/** O aviso da tela Entrar, escolhido pelo `?error=` (lista fechada: o endereço nunca vira texto). */
export async function LoginNotice({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { error, provider } = await searchParams;
  if (error === "beta_closed") return <BetaClosedNotice className="mb-5" />;
  if (typeof error === "string" && Object.hasOwn(SOCIAL_REASONS, error)) {
    if (!asSocialProvider(provider)) return null;
    return (
      <SocialNotice key={error} reason={SOCIAL_REASONS[error as keyof typeof SOCIAL_REASONS]} />
    );
  }
  return <LinkErrorNotice searchParams={searchParams} />;
}
