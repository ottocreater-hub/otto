# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Otto: uso local

Requer Docker rodando (no Mac: `export PATH=$PATH:~/.docker/bin` se o `docker` não estiver no PATH). A CLI do Supabase é devDependency do repositório: não instale nada global.

```bash
pnpm exec supabase start     # sobe o stack local (Studio :54323, e-mails no Mailpit :54324)
pnpm db:reset                # recria o banco do zero a partir de supabase/migrations
pnpm db:test                 # roda os testes pgTAP em supabase/tests
pnpm db:types                # regenera packages/shared/src/db.types.ts
pnpm exec supabase status    # URLs e chaves LOCAIS (nunca cole em chat, issue ou commit)
pnpm exec supabase stop
```

Regras:

- A secret/service-role key nunca vai para o site, o app, o repositório nem o CI. O site usa só a chave publishable e a sessão do usuário (RLS + RPCs).
- Toda migration que cria tabela em `public` traz `enable row level security` + `revoke all` + grants explícitos.
- Esta CLI (3.x) usa `config.jsonc`, não `config.toml`.

## Beta fechado (B1.5, plano 7.12)

Só cria conta quem está em `public.beta_allowlist` (e-mail exato ou domínio). O gancho `before_user_created` do Auth
(`config.jsonc` → `auth.hook`) chama `public.before_user_created_hook`; a recusa é `403 signup_not_allowed`.

- Ordem para ativar numa stack que já roda: 1) `supabase migration up` (cria tabela e função), 2) inserir o domínio de teste
  (`insert into public.beta_allowlist (domain, note) values ('example.test', 'dev/QA local') on conflict do nothing;`, o `seed.sql`
  só roda no `db reset`), 3) reiniciar o Auth para ler o `config.jsonc` (`supabase stop` e `start`, só com aviso do Fernando).
  Se o gancho ligar antes da função existir, todo cadastro falha.
- Adicionar alguém (SQL no editor do Supabase): `insert into public.beta_allowlist (email, note) values ('pessoa@exemplo.com', 'convite 14/12');`
  O e-mail precisa estar em minúsculas e sem espaços.
- Na nuvem a tabela começa vazia e leva só e-mails, nunca domínio. Antes do beta aberto a lista sai e entra o CAPTCHA.
- O gancho só roda no GoTrue, no cadastro pela API pública (recusa: 403, `error_code` "unknown", `msg` "signup_not_allowed"). Medido na stack local em 14/12: o admin API (`/auth/v1/admin/users`, usado pelos roteiros da QA) NÃO passa pelo gancho, e `insert` direto em `auth.users` (pgTAP) também não.

## Lista de espera (B1.6, plano 7.13)

Quem tenta se cadastrar sem convite pede acesso pela lista de espera (`public.waitlist`: só e-mail e data). A escrita passa só por
`public.join_waitlist(text)` (não devolve nada; tetos silenciosos de 300/hora e 10 mil no total; formato inválido → `22023`).
Ninguém lê a tabela pela API pública, nem `service_role`.

- O dono aprova pelo editor SQL do painel: veja `supabase/snippets/waitlist.sql` (pendentes, aprovar, avisar, apagar).
- Depois de aprovar, o dono **sempre** avisa a pessoa por e-mail, à mão (a tela promete "We'll email you when there's a spot").
  Modelo pronto para copiar: [`docs/design/textos/email-aprovacao-beta.md`](../docs/design/textos/email-aprovacao-beta.md).
- A função pode ser chamada direto pelo REST com a chave pública (risco aceito no plano, limitado pelos tetos do banco).
- A web limita por IP (5 a cada 10 min) e no total (60/min). O IP vem só do cabeçalho em `OTTO_TRUSTED_IP_HEADER`.
