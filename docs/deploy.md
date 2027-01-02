# Deploy do Otto (produção)

- **Site:** https://useotto.vercel.app (projeto Vercel `otto-studio`, plano Hobby, raiz `apps/studio`, Node 22, pnpm via Corepack).
- **Banco:** projeto Supabase `otto` (ref `mrjlgelcwwsdtkzbcohx`, us-east-1, plano Free).
- **Variáveis na Vercel:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `OTTO_TRUSTED_COUNTRY_HEADER=x-vercel-ip-country`, `ENABLE_EXPERIMENTAL_COREPACK=1`. Nenhuma chave secreta do Supabase vai para a Vercel.
- **Auth:** cadastro aberto, sem confirmação por e-mail (decisão do dono, 2026-12-18), porque o e-mail grátis do Supabase só chega à equipe. Ela é ligada junto com o e-mail próprio (abaixo); enquanto estiver desligada, o site esconde a recuperação de senha. Gancho de beta fechado desligado. Templates de e-mail só mudam com SMTP próprio (ex.: Resend com domínio).

## Como publicar uma versão nova

O projeto da Vercel está ligado ao GitHub (`ottocreater-hub/otto`):

- **Cada PR** ganha um link de pré-visualização (preview) da Vercel.
- **Cada merge na `main`** publica sozinho em produção. A `main` só aceita PR aprovado pelo dono, com o CI verde.

Passos:

1. Migrations (quando o PR tiver migration nova): **antes** do merge, porque ele publica sozinho. Nunca `db:reset`. Migration é sempre aditiva, para o site antigo continuar funcionando até o deploy novo. Rode na pasta que está no commit aprovado, sem mudanças locais e depois de `pnpm install --frozen-lockfile`, para usar a versão da CLI fixada no repositório (o `--remote=<ref>` dispensa ligar a pasta ao projeto):

   ```bash
   read -rs SUPABASE_ACCESS_TOKEN && export SUPABASE_ACCESS_TOKEN   # cole o token e tecle Enter
   pnpm exec supabase db push --remote=mrjlgelcwwsdtkzbcohx --dry-run   # só lista
   pnpm exec supabase db push --remote=mrjlgelcwwsdtkzbcohx             # aplica
   unset SUPABASE_ACCESS_TOKEN
   ```

   Antes de aplicar, confira que o ensaio só lista as migrations esperadas.
2. Site: automático no merge. Deploy manual só em emergência: na raiz do repo, `VERCEL_TOKEN=... npx vercel@latest deploy --prod --yes` (o `.vercelignore` impede subir `.env*` e caches).
3. Conferir: `/pt` e `/login` 200, `/today` 307 para login, `/api/mcp/whoami` 401, `POST /api/mcp` sem token 401.

## E-mail próprio (Resend)

Sem isso, o e-mail do Supabase não chega a quem não é da equipe do projeto. Com a confirmação de e-mail desligada, o site nem oferece "Esqueci a senha" (a página avisa que ainda não está disponível). O script abaixo grava o SMTP **e liga "Confirm email"** no mesmo passo; o site percebe sozinho, sem publicar de novo.

**Antes de rodar o script, publique o site:** o link do e-mail de recuperação abre a página `/confirm` (botão "Continuar"), que só existe na versão nova.

1. **Domínio:** em [resend.com/domains](https://resend.com/domains), adicione o domínio, crie no seu provedor de DNS os registros que o Resend mostrar e espere aparecer como **Verified**.
2. **Chave:** em [resend.com/api-keys](https://resend.com/api-keys), crie uma chave com permissão **Sending access** (só envio), restrita a esse domínio.
3. **Token do Supabase:** em [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens). Ele dá acesso à conta toda: apague depois de usar.
4. **Ensaio e gravação**, na raiz do repositório. O `read -s` evita que os segredos fiquem no histórico do terminal:

   ```bash
   read -rs RESEND_API_KEY && export RESEND_API_KEY                 # cole a chave e tecle Enter
   read -rs SUPABASE_ACCESS_TOKEN && export SUPABASE_ACCESS_TOKEN   # cole o token e tecle Enter
   export EMAIL_REMETENTE=ola@seudominio.com                        # endereço no domínio verificado
   node scripts/configurar-email.mjs             # ensaio: só mostra o que vai mudar
   node scripts/configurar-email.mjs --aplicar   # grava e liga "Confirm email"
   unset RESEND_API_KEY SUPABASE_ACCESS_TOKEN
   ```

   Opcionais: `EMAIL_REMETENTE_NOME` (padrão `Otto`), `EMAIL_LIMITE_POR_HORA` (padrão 30; o plano grátis do Resend envia até 100 por dia), `SUPABASE_PROJECT_REF` (padrão: o projeto `otto`). Confira no ensaio a linha "Confirmação de e-mail no cadastro: desligada -> será LIGADA". Para gravar só o SMTP, use `--sem-confirmacao` (a recuperação continua escondida). O **Site URL** do Auth precisa ser o endereço do site (o script não grava se for outro; para outro domínio, informe `EMAIL_SITE_URL`). Se ele avisar sobre **Redirect URLs**, ajuste no painel do Supabase (Authentication > URL Configuration).
5. **Teste logo em seguida**, com um e-mail que **não** seja da equipe: crie uma conta, abra o e-mail de confirmação e entre. Depois use "Esqueci a senha": confira se chegou, abra o link em **outro aparelho** (o celular, por exemplo), troque a senha e entre.
6. **Se o e-mail não chegar, desfaça já:** desligue Authentication > Sign In / Providers > Email > Confirm email no painel. Com ela ligada e o envio quebrado, ninguém novo consegue entrar. Contas criadas antes continuam valendo.

   Limite conhecido: se o link de **confirmação** for aberto em outro aparelho, a conta é confirmada, mas o site mostra "link expirado"; basta entrar com a senha (o mesmo vale para a conta criada dentro do aplicativo de computador, porque o link abre no navegador). Hoje a página `/confirm` só aceita o link de recuperação. Para usá-la também na confirmação: acrescente `"email"` em `ACCEPTED_TYPES` (`src/lib/auth/email-link.ts`, em `apps/studio`), troque em `supabase/templates/confirmation.html` o `{{ .ConfirmationURL }}` por `{{ .SiteURL }}/confirm?token_hash={{ .TokenHash }}&type=email`, ajuste os testes e publique o site **antes** de rodar o script.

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

## Login do aplicativo pelo navegador

O app desktop abre o navegador, a pessoa confirma com um clique e o app recebe um código de uso único (60 s). Quem troca o código por uma sessão é a Edge Function `desktop-login`, a **única** parte que usa a chave de administrador. O Supabase entrega essa chave à função sozinho: **não há segredo para cadastrar**, e ela não vai para a Vercel, o app, o repositório, o CI nem outra função.

### Publicar (antes do merge na `main`, e antes de lançar o app)

1. **Migrations** `20261222000300_desktop_login_codes` e `20261222000400_desktop_login_confirm` (`db push`, como no passo 1 de "Como publicar"). São aditivas: o site atual não muda. As duas têm de estar aplicadas **antes** da função: sem a segunda, nenhum login pelo app termina.
2. **Função**, na raiz do repositório:

   ```bash
   read -rs SUPABASE_ACCESS_TOKEN && export SUPABASE_ACCESS_TOKEN   # cole o token e tecle Enter
   pnpm exec supabase functions deploy desktop-login --remote=mrjlgelcwwsdtkzbcohx --no-verify-jwt
   unset SUPABASE_ACCESS_TOKEN
   ```

   O `--no-verify-jwt` é obrigatório: quem chama ainda não tem sessão. A proteção é o código mais a prova PKCE.
3. **Variável na Vercel** (`otto-studio`): `OTTO_TRUSTED_IP_HEADER=x-real-ip`. Sem ela não há limite de tentativas por pessoa, só o limite geral.
4. **Site:** merge na `main`.
5. **Conferir**, sem usar conta nenhuma:
   - `https://useotto.vercel.app/desktop/exchange` aberto no navegador responde `405`.
   - O comando abaixo, 21 vezes em menos de 10 minutos: responde `400 invalid_code` (migration e função no ar) e, por volta da 21ª, `429` (o IP da pessoa está chegando). O limite conta IP de saída da Vercel + IP da pessoa: se o da Vercel variar, o `429` pode demorar mais. Ele passa sozinho em até 10 minutos.

     ```bash
     curl -s -w " %{http_code}\n" https://useotto.vercel.app/desktop/exchange -H 'x-otto-desktop: 1' -H 'content-type: application/json' \
       -d '{"code":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","code_verifier":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}'
     ```

   - Logo depois, no SQL Editor, tem de dar `false`. Se der `true`, a função não está recebendo o IP em `cf-connecting-ip` e todos dividem o mesmo limite geral (600 falhas a cada 10 min): descubra o cabeçalho certo e grave em `OTTO_TRUSTED_IP_HEADER` nos secrets da função (nunca um cabeçalho que o cliente possa escrever).

     ```sql
     select exists(select 1 from public.desktop_login_attempts where bucket = sha256(convert_to('platform:unknown', 'UTF8')));
     ```

### Desligar rápido

1. **Parar de emitir códigos** (imediato, no SQL Editor): `revoke execute on function public.create_desktop_login_code(text) from authenticated;`. Códigos já emitidos vencem em 60 s. Para religar, o mesmo comando com `grant ... to authenticated`.
2. **Tirar a chave de administrador de uso** (token lido como no passo 2 da publicação): `pnpm exec supabase functions delete desktop-login --remote=mrjlgelcwwsdtkzbcohx`. A troca passa a responder `503`. Para religar, repita o passo 2 da publicação.

O login com e-mail e senha continua funcionando no site e no app, e quem já entrou no app continua conectado. O botão "Entrar pelo navegador" segue aparecendo, mas mostra erro.

### O que muda para quem usa

- **"Sair"** agora encerra só o aparelho em que foi usado. Antes encerrava todos. Trocar a senha continua encerrando os outros.
- Entrar pelo navegador **invalida um "Esqueci a senha" pendente** da mesma conta: é só pedir o e-mail de novo (aceito pelo dono).
- **Medir depois de publicar:** o Auth aceita por padrão 30 verificações a cada 5 minutos por IP, e quem chama é a função. O limite pode então ser dividido por **todos** os logins pelo app: estourado, o app pede para tentar de novo. Não medido em produção.

## Entrar com o Google (leva D)

O site só oferece o Google. A trava do banco também sabe tratar o GitHub, mas ele fica **desligado no painel**: ligado lá, aceitaria entradas por endereço direto, mesmo sem botão no site.

Ordem: **conferir** (só leitura) → **as 2 migrations juntas**, `20261228000200_social_login_guard` e `20261228000300_live_session_raises` (no mesmo `db push`) → o dono liga o Google → testar com as contas combinadas → site com o botão. A `0300` entra **antes do site**: sem ela, uma sessão encerrada recebe lista vazia e o site pode descartar texto não salvo. Para quem está com a sessão válida, nada muda com e-mail e senha.

**A trava nunca sai com um provedor ligado.** Se der errado, desligue o provedor no painel primeiro (quem só tem login social fica de fora até religar). Tirar só o botão não fecha a porta.

### 1. Conferir em produção, só leitura

No SQL Editor. A primeira consulta tem de voltar **vazia**:

```sql
-- tabelas e colunas do Auth que a trava usa (uma coluna faltando só daria erro na hora do login)
with need(tab, col) as (values
  ('identities','identity_data'), ('identities','provider'), ('identities','user_id'),
  ('users','encrypted_password'), ('users','phone'), ('users','phone_change'), ('users','phone_change_token'),
  ('users','email_change'), ('users','email_change_token_new'), ('users','email_change_token_current'),
  ('users','confirmation_token'), ('users','recovery_token'), ('users','reauthentication_token'),
  ('sessions','not_after'), ('refresh_tokens','user_id'), ('flow_state','user_id'), ('flow_state','linking_target_id'),
  ('one_time_tokens','user_id'), ('mfa_factors','user_id'), ('mfa_recovery_code_sets','user_id'),
  ('webauthn_challenges','user_id'), ('webauthn_credentials','user_id'),
  ('oauth_authorizations','user_id'), ('oauth_consents','user_id'))
select n.* from need n
 where not exists (select 1 from information_schema.columns c
                    where c.table_schema = 'auth' and c.table_name = n.tab and c.column_name = n.col);
```

Esta também tem de voltar **vazia** (o que o `postgres`, dono das funções, precisa poder fazer):

```sql
with need(t, p) as (
  select t, 'delete' from unnest(array['auth.identities','auth.sessions','auth.refresh_tokens','auth.flow_state',
    'auth.one_time_tokens','auth.mfa_factors','auth.mfa_recovery_code_sets','auth.webauthn_challenges',
    'auth.webauthn_credentials','auth.oauth_authorizations','auth.oauth_consents']) t
  union all select t, 'trigger' from unnest(array['auth.users','auth.identities','auth.mfa_factors',
    'auth.webauthn_credentials','auth.oauth_consents']) t
  union all values ('auth.users','select'), ('auth.users','update'), ('auth.identities','select'), ('auth.sessions','select'))
select * from need where not has_table_privilege('postgres', t, p);
```

E esta deve listar só `email` (ninguém entrou por provedor social antes da trava):

```sql
select provider, count(*) from auth.identities group by 1;
```

No painel:

- **Versão do Auth** (`GET <url do projeto>/auth/v1/health` com a chave publicável no cabeçalho `apikey`). Lida em produção em 01/01/2027: `v2.201.0`. A trava, a junção e a corrida com a senha antiga foram testadas em laboratório na `v2.199.0`, na `v2.200.0` e na `v2.201.0`, com o mesmo resultado. Versão diferente: refazer os testes antes de ligar o Google. **Abaixo de `v2.198.0`, não ligar o Google:** só a partir dela o próprio Auth confere a senha de novo, com a conta travada, antes de criar a sessão (`LockEncryptedPassword`). Sem isso, um login com a senha antiga que já estava em andamento na hora da junção pode ganhar uma sessão, e a migration não cobre essa falta.
- **Validade do token** em 900 s (seção "Validade do JWT").
- **Ligação manual de contas** (manual linking) **desligada**.
- **Endereços de retorno:** só os `/auth/callback` exatos do site, sem `*`.

**`20270101000200_social_guard_lock_order`** (depois da leva D): só troca o corpo de `guard_social_identity`, para a entrada com o Google não cruzar travas com a renovação de sessão da mesma conta (`deadlock`). Pode ir em `db push` com o Google ligado: o gatilho e os privilégios ficam, e as regras não mudam. Volta: recriar a função com o corpo da `20261228000200`.

### 2. Depois das migrations, antes de ligar o Google

```sql
select tgrelid::regclass as tabela, tgname from pg_trigger
 where tgname in ('guard_social_identity','require_session_after_cut','refuse_contact_change_after_cut','refuse_credential_after_cut')
 order by 1, 2;                                                   -- 6 linhas
select count(*) from pg_policies where policyname = 'live_session'; -- 13
select count(*) from pg_policies
 where policyname = 'live_session' and qual like '%assert_live_session%' and with_check like '%assert_live_session%'; -- 13 (a 0300)
```

Entrar com e-mail e senha no site e no app, abrir um cartão com imagem, sair e entrar de novo.

**Atualização do Auth:** os gatilhos da trava dependem de colunas de `auth.users` (`email`, `phone`, `encrypted_password`, entre outras). O Postgres recusa mudar o tipo delas enquanto o gatilho existir. Se uma atualização do Auth falhar por isso, desligue primeiro os provedores no painel, retire o gatilho, atualize e recrie o gatilho antes de religar. O `api_tokens_revoke_on_password_change` (desde a migration `20261222000100`) já tem o mesmo traço, por depender de `encrypted_password`: enquanto ele estiver fora, trocar a senha não revoga as chaves do conector.

### O que muda para quem usa

- **Token de sessão encerrada** (saiu, trocou a senha, junção) para de ler e gravar na hora, sem esperar os 15 minutos. A resposta é erro, não lista vazia: `403` com código `28000` nas tabelas e funções (contagem sem corpo) e `500` com `database error, code: 28000` no Storage. Exceção aceita: quando nenhuma linha chega ao filtro (conta sem nada ali), a resposta ainda pode vir vazia.
- **Junção** (entrar com o Google numa conta com senha, com e-mail que prova o dono): senha, sessões, links pendentes, segundo fator e chaves do conector antigos caem. Cartões e imagens ficam.
- **Nas 24 h seguintes à junção**, essa conta não aceita troca de e-mail ou telefone, segundo fator, chave de acesso nem autorização a aplicativo, e senha nova só de quem está logado. Vale também para o painel de administração. "Esqueci a senha" continua funcionando.

## Limites conhecidos

- Sem a migration da leva D, um JWT já emitido continua valendo até expirar depois de a sessão acabar (15 min; 1 h enquanto o painel não for ajustado). Com ela, o banco recusa na hora; um endereço de imagem já assinado continua abrindo até vencer.
- **Link de envio de imagem** criado antes do corte da conta (a junção com o Google) ainda funciona depois dele, até vencer: a imagem enviada por ele aparece no cartão da dona (reproduzido na revisão). O prazo do link é de 2 h, como documentado; o vencimento não foi medido. Já o envio direto com a sessão encerrada é recusado. A brecha já existe hoje na troca de senha e não vem da migration da leva D. Correção: quando a regra provisória `card_images_obj_insert_v0` (`20261217000200_card_images_v0_direct_upload.sql`) for substituída.
- A Vercel aceita corpo de até 4,5 MB por requisição: imagem enviada pelo conector (add_card_image) acima disso falha. Upload pelo navegador vai direto ao Storage e aceita até 10 MB.
- O conector local (`apps/mcp/dist/otto-mcp.mjs`) só é preciso para anexar imagens do computador; ele é gerado a partir do repositório. Para o resto, o Claude se conecta por endereço em `<site>/api/mcp` com o token pessoal.
- O limite por minuto do `/api/mcp` depende da regra no Firewall da Vercel (300 requisições a cada 60 s por IP, passo 3 acima). Ela não vem do código: num projeto novo, só valem os limites do banco (criação de cartões, imagens, tokens e total de cartões) até alguém ligar a regra. Pessoas atrás do mesmo IP dividem os 300.
