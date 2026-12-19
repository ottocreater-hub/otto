import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertSiteUrl } from "./site-url-check";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  transpilePackages: ["@dino/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // Só o `next build`: `next dev` e `next start` seguem funcionando sem a variável.
  if (phase === PHASE_PRODUCTION_BUILD) assertSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  return withNextIntl(nextConfig);
}
