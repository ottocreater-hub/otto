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

1. Migrations (quando o PR tiver migration nova): **antes** do merge, porque ele publica sozinho. Rode na pasta que está no commit aprovado, sem mudanças locais: `SUPABASE_ACCESS_TOKEN=... npx supabase@latest db push --remote --dry-run`, confira que só aparecem as migrations esperadas e repita sem `--dry-run`. Nunca `db:reset`. Migration é sempre aditiva, para o site antigo continuar funcionando até o deploy novo.
2. Site: automático no merge. Deploy manual só em emergência: na raiz do repo, `VERCEL_TOKEN=... npx vercel@latest deploy --prod --yes` (o `.vercelignore` impede subir `.env*` e caches).
3. Conferir: `/pt` e `/login` 200, `/today` 307 para login, `/api/mcp/whoami` 401, `POST /api/mcp` sem token 401.

## E-mail próprio (Resend)

Sem isso, "Esqueci a senha" não chega a quem não é da equipe do projeto no Supabase.

**Antes de rodar o script, publique o site:** o link do e-mail de recuperação abre a página `/confirm` (botão "Continuar"), que só existe na versão nova.

1. **Domínio:** em [resend.com/domains](https://resend.com/domains), adicione o domínio, crie no seu provedor de DNS os registros que o Resend mostrar e espere aparecer como **Verified**.
2. **Chave:** em [resend.com/api-keys](https://resend.com/api-keys), crie uma chave com permissão **Sending access** (só envio), restrita a esse domínio.
3. **Token do Supabase:** em [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens). Ele dá acesso à conta toda: apague depois de usar.
4. **Ensaio e gravação**, na raiz do repositório. O `read -s` evita que os segredos fiquem no histórico do terminal:

   ```bash
   read -rs RESEND_API_KEY && export RESEND_API_KEY                 # cole a chave e tecle Enter
   read -rs SUPABASE_ACCESS_TOKEN && export SUPABASE_ACCESS_TOKEN   # cole o token e tecle Enter
   export EMAIL_REMETENTE=ola@seudominio.com                        # endereço no domínio verificado
   node scripts/configurar-email.mjs             # só mostra o que vai mudar
   node scripts/configurar-email.mjs --aplicar   # grava
   unset RESEND_API_KEY SUPABASE_ACCESS_TOKEN
   ```

   Opcionais: `EMAIL_REMETENTE_NOME` (padrão `Otto`), `EMAIL_LIMITE_POR_HORA` (padrão 30; o plano grátis do Resend envia até 100 por dia), `SUPABASE_PROJECT_REF` (padrão: o projeto `otto`). O script não liga nem desliga a confirmação de e-mail. O **Site URL** do Auth precisa ser o endereço do site (o script não grava se for outro; para outro domínio, informe `EMAIL_SITE_URL`). Se ele avisar sobre **Redirect URLs**, ajuste no painel do Supabase (Authentication > URL Configuration).
5. **Teste a recuperação:** no site, "Esqueci a senha" com um e-mail que **não** seja da equipe. Confira se chegou, abra o link em **outro aparelho** (o celular, por exemplo), troque a senha e entre.
6. **Só depois** avalie ligar a confirmação de e-mail (Authentication > Sign In / Providers > Email > Confirm email). Teste um cadastro novo logo em seguida. Limite conhecido: se o link de **confirmação** for aberto em outro aparelho, a conta é confirmada, mas o site mostra "link expirado"; basta entrar com a senha. Hoje a página `/confirm` só aceita o link de recuperação. Para usá-la também na confirmação: acrescente `"email"` em `ACCEPTED_TYPES` (`src/lib/auth/email-link.ts`, em `apps/studio` e `apps/web`), troque em `supabase/templates/confirmation.html` o `{{ .ConfirmationURL }}` por `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&type=email`, ajuste os testes e publique o site **antes** de rodar o script.

Ao mudar um modelo em `supabase/templates/` ou um assunto em `supabase/config.jsonc`, rode o script de novo: o merge na `main` não atualiza os e-mails.

## Regra de senha (aplicar na publicação)

Depois que o site novo estiver no ar, em **Authentication > Sign In / Providers > Email** no painel do Supabase:

- **Minimum password length:** `10`
- **Password requirements:** letras e números (`letters_digits`)

É a mesma regra de `supabase/config.jsonc`. Senhas antigas continuam entrando; a regra vale para cadastro e nova senha. A lista de senhas comuns é checada pelo site (`packages/shared/src/schemas/auth.ts`).

## Validade do JWT (aplicar na publicação)

No painel do Supabase, em **Authentication > Sessions**, mude a validade do access token (JWT expiry) para `900` segundos (hoje o padrão é `3600`). É o mesmo valor de `supabase/config.jsonc`. Tokens já emitidos mantêm o prazo antigo. O site renova a sessão sozinho: quem está usando não é desconectado.

## Ordem de publicação (correções de contas)

O merge na `main` publica o site sozinho: faça os passos 1 a 3 **antes** do merge.

1. **Consulta só de leitura**, no SQL Editor de produção. Tem de dar `t, t`; se não der, pare.

   ```sql
   select has_table_privilege('postgres','auth.users','trigger'), has_table_privilege('postgres','auth.sessions','select');
   ```

2. **As 2 migrations:** `20261222000100_revoke_api_tokens_on_password_change` e `20261222000200_create_api_token_live_session` (`db push`, como no passo 1 de "Como publicar").
3. **Limite por minuto na Vercel** para `/api/mcp`, no Firewall do projeto `otto-studio` (caminhos que começam com `/api/mcp`, por IP, 300 requisições a cada 60 s, resposta 429).
4. **Site:** merge na `main`.
5. **Regra de senha** no painel (seção "Regra de senha").
6. **Validade do JWT** no painel (seção "Validade do JWT").
7. **E-mail por último** (seção "E-mail próprio"): o link novo depende da página `/confirm` já publicada.

## Voltar atrás

1. **Site:** na Vercel, **Instant Rollback** para a publicação anterior. No plano Hobby só dá para voltar uma: não faça outro merge na `main` até conferir o site novo.
2. O rollback **desliga a publicação automática**. Corrija ou reverta por PR e promova a publicação nova na mão; isso religa o automático. Nunca `reset` na `main`.
3. **Migrations ficam.** São aditivas, e o site anterior funciona com elas.
4. **Regra de senha:** se a volta for durar, retorne para 8 caracteres, sem exigência. O site anterior aceita 8, mas o Supabase recusaria com erro genérico.
5. **JWT:** pode ficar em 900 s.
6. **E-mail:** o link novo abre `/confirm`, que não existia antes. Restaure o modelo de recuperação com `{{ .ConfirmationURL }}` ou, de preferência, corrija para a frente.

## Limites conhecidos

- Trocar a senha revoga os tokens do conector e impede que as outras sessões criem tokens. Mas um JWT já emitido continua valendo até expirar (15 min; 1 h enquanto o painel de produção não for ajustado): nesse intervalo a sessão antiga ainda **lê, edita, cria e apaga cartões**.
- A Vercel aceita corpo de até 4,5 MB por requisição: imagem enviada pelo conector (add_card_image) acima disso falha. Upload pelo navegador vai direto ao Storage e aceita até 10 MB.
- O conector local (`apps/mcp/dist/dino-mcp.mjs`) só é preciso para anexar imagens do computador; ele é gerado a partir do repositório. Para o resto, o Claude se conecta por endereço em `<site>/api/mcp` com o token pessoal.
- O limite por minuto do `/api/mcp` depende da regra no Firewall da Vercel (300 requisições a cada 60 s por IP, passo 3 acima). Ela não vem do código: num projeto novo, só valem os limites do banco (criação de cartões, imagens, tokens e total de cartões) até alguém ligar a regra. Pessoas atrás do mesmo IP dividem os 300.
