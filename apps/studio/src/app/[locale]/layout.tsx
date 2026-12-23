import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Fredoka, Inter, JetBrains_Mono } from "next/font/google";
import { DesktopFlag } from "@/components/app/desktop-flag";
import { FormDraftRestore } from "@/components/app/form-draft-restore";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LOCALE_SEGMENTS, localeFromSegment } from "@/i18n/locales";
import { getSiteUrl } from "@/lib/env";
import "../globals.css";

const inter = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-inter",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});
const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-fredoka",
  display: "swap",
});

export function generateStaticParams() {
  return LOCALE_SEGMENTS.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const locale = localeFromSegment((await params).locale);
  if (!locale) return {};
  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    metadataBase: new URL(getSiteUrl()),
    title: { template: "%s · Otto", default: t("title") },
    description: t("description"),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#17141d" },
  ],
};

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const locale = localeFromSegment((await params).locale);
  if (!locale) notFound();
  setRequestLocale(locale);

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${mono.variable} ${fredoka.variable} h-full antialiased`}
    >
      <head>
        <DesktopFlag />
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        {/* Primeiro no corpo: no Electron, o que vem depois e é clicável recorta a área de arrastar. */}
        <div aria-hidden="true" className="drag-strip hidden desktop:block" />
        <NextIntlClientProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="light"
            enableSystem
            disableTransitionOnChange
          >
            <TooltipProvider>{children}</TooltipProvider>
            <Toaster />
            <FormDraftRestore />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
