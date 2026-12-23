import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { resolveLocale } from "@/i18n/server";
import { MarketingNav } from "@/components/marketing/marketing-nav";

export default async function MarketingLayout({ children, params }: LayoutProps<"/[locale]">) {
  await resolveLocale(params);
  return (
    <div className="flex min-h-svh flex-1 flex-col bg-background text-foreground">
      <MarketingNav />
      <div className="flex flex-1 flex-col">{children}</div>
      <MarketingFooter />
    </div>
  );
}
