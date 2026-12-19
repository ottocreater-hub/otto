import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { assertSiteUrl } from "./site-url-check";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  transpilePackages: ["@dino/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  // O nome antigo da área logada (era o scanner) cai na tela inicial "Hoje", em vez de 404.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/today", permanent: false },
      { source: "/dashboard/:path*", destination: "/today", permanent: false },
    ];
  },
  // O proxy do Next guarda o corpo em memória (padrão 10 MB) e as rotas /api/mcp/* passam por ele: uma imagem de
  // 10 MB chegaria cortada. 11 MB deixa passar o teto da imagem; a rota ainda confere o tamanho real.
  experimental: { proxyClientMaxBodySize: "11mb" },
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
