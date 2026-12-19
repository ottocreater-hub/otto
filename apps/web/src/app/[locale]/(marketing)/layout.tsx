import type { Viewport } from "next";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { resolveLocale } from "@/i18n/server";
import { MarketingNav } from "@/components/marketing/marketing-nav";

/** O grupo (marketing) é sempre escuro, mesmo com o sistema em tema claro. */
export const viewport: Viewport = { themeColor: "#0B0E0C", colorScheme: "dark" };

export default async function MarketingLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <div className="dark flex min-h-svh flex-1 flex-col bg-background text-foreground">
      <MarketingNav />
      <div className="flex flex-1 flex-col">{children}</div>
      <MarketingFooter />
    </div>
  );
}
