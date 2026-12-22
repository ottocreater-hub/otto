import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertSiteUrl } from "./site-url-check";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// /confirm carrega o token do e-mail no endereço: não pode ser emoldurada por outro site (clique enganado no botão)
// nem mandar esse endereço como referência.
const CONFIRM_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@dino/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    // O segundo cobre `/pt/confirm`, que o proxy redireciona (308) para `/confirm`.
    return ["/confirm", "/:locale/confirm"].map((source) => ({ source, headers: CONFIRM_HEADERS }));
  },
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
