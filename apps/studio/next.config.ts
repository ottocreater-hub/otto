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

// Login do aplicativo: o botão "Entrar no aplicativo" não pode ser emoldurado. `strict-origin` (e não `no-referrer`)
// para o POST antes de o React assumir a página continuar saindo com `Origin`.
const DESKTOP_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Referrer-Policy", value: "strict-origin" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@dino/shared", "@dino/mcp"],
  cacheComponents: true,
  // O selo de desenvolvimento do Next cobria o item "Conectar ao Claude" da barra lateral.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
  async headers() {
    // O segundo cobre `/pt/confirm`, que o proxy redireciona (308) para `/confirm`.
    return [
      ...["/confirm", "/:locale/confirm"].map((source) => ({ source, headers: CONFIRM_HEADERS })),
      ...["/desktop/:path*", "/:locale/desktop/:path*"].map((source) => ({
        source,
        headers: DESKTOP_HEADERS,
      })),
    ];
  },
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
