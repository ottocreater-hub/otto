# Deploy do Otto (produção)

- **Site:** https://useotto.vercel.app (projeto Vercel `otto-studio`, plano Hobby, raiz `apps/studio`, Node 22, pnpm via Corepack).
- **Banco:** projeto Supabase `otto` (ref `mrjlgelcwwsdtkzbcohx`, us-east-1, plano Free).
- **Variáveis na Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `DINO_TRUSTED_COUNTRY_HEADER=x-vercel-ip-country`, `ENABLE_EXPERIMENTAL_COREPACK=1`. Nenhuma chave secreta do Supabase vai para a Vercel.
- **Auth:** cadastro aberto, sem confirmação por e-mail (decisão do dono, 2026-12-18), porque o e-mail grátis do Supabase só chega à equipe. Gancho de beta fechado desligado. Templates de e-mail só mudam com SMTP próprio (ex.: Resend com domínio).

## Como publicar uma versão nova

O projeto da Vercel está ligado ao GitHub (`ottocreater-hub/otto`):

- **Cada PR** ganha um link de pré-visualização (preview) da Vercel.
- **Cada merge na `main`** publica sozinho em produção. A `main` só aceita PR aprovado pelo dono, com o CI verde.

Passos:

1. Migrations (quando o PR tiver migration nova): depois do merge, `SUPABASE_ACCESS_TOKEN=... npx supabase@latest db push --remote` (confirmar antes; nunca db:reset). Migration é sempre aditiva, para o site antigo continuar funcionando até o deploy novo.
2. Site: automático no merge. Deploy manual só em emergência: na raiz do repo, `VERCEL_TOKEN=... npx vercel@latest deploy --prod --yes` (o `.vercelignore` impede subir `.env*` e caches).
3. Conferir: `/pt` e `/login` 200, `/today` 307 para login, `/api/mcp/whoami` 401.

## Limites conhecidos

- A Vercel aceita corpo de até 4,5 MB por requisição: imagem enviada pelo conector (add_card_image) acima disso falha. Upload pelo navegador vai direto ao Storage e aceita até 10 MB.
- O conector do Claude é um arquivo local (`apps/mcp/dist/dino-mcp.mjs`); outras pessoas ainda não têm como baixá-lo.
