# Google e GitHub falsos, só para teste

Um segundo Supabase neste computador (projeto, portas e banco próprios) ligado a um Google e um GitHub de mentira. O Supabase da equipe, a porta 3000 e a produção não são tocados.

## Usar

Precisa do Docker aberto e das dependências instaladas (`pnpm install`). Rode na raiz do commit que vai testar: o banco do laboratório nasce com as migrações dessa pasta.

```sh
node tools/social-lab/lab.mjs up     # sobe o Supabase do laboratório e o provedor falso
node tools/social-lab/lab.mjs app    # site em http://localhost:3107 (Ctrl+C para parar)
node tools/social-lab/lab.mjs down   # apaga contêineres, banco e arquivos do laboratório
```

Mudou o código do banco? `down` e `up` de novo. Depois de reiniciar o Mac, também: os arquivos do laboratório ficam em `/tmp` e somem.

| Onde             | Endereço                                                       |
| ---------------- | -------------------------------------------------------------- |
| Site             | http://localhost:3107                                          |
| API              | http://127.0.0.1:56321                                         |
| E-mails enviados | http://127.0.0.1:56324                                         |
| Banco            | `docker exec -it supabase_db_otto-lab-social psql -U postgres` |

No site, "Continuar com o Google" abre a página falsa (faixa amarela). O site não oferece o GitHub; ele fica aqui só para testar a trava do banco, pelo endereço direto:
`http://127.0.0.1:56321/auth/v1/authorize?provider=github&redirect_to=http://localhost:3107/auth/callback` (ou `provider=google`). Esse atalho mostra só a ida e a volta do provedor: o site não abre sessão por ele.

## O que escolher na página falsa

| Para testar                        | Faça                                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| E-mail não verificado              | Desmarque "E-mail verificado"                                        |
| Conta de empresa (`hd`, só Google) | E-mail `alguem@empresa.example.test`, domínio `empresa.example.test` |
| Prova pelo GitHub                  | Use um Gmail inventado `otto-teste...@gmail.com`                     |
| Outro perfil com o mesmo e-mail    | Informe outro "número da conta"                                      |
| E-mail secundário (só GitHub)      | Preencha "Segundo e-mail"                                            |
| Pessoa cancelou                    | "Cancelar"                                                           |
| Falhas                             | Os três botões "Falhar"                                              |
| Beta fechado                       | E-mail `alguem@fora.example.test`                                    |

- Só entram e-mails `@example.test` (e subdomínios) ou Gmail começando por `otto-teste`. O laboratório não envia e-mail para fora.
- O site não confirma e-mail no cadastro, como a produção hoje. Para ligar a confirmação: `up --confirm-email`.

## Como o Auth volta ao site (medido, sem a trava)

| Escolha                  | `error`         | `error_code`         | `error_description`                                 |
| ------------------------ | --------------- | -------------------- | --------------------------------------------------- |
| Cancelar                 | `access_denied` | (ausente)            | texto do provedor                                   |
| Beta fechado             | `access_denied` | (vazio)              | `signup_not_allowed`                                |
| Provedor devolve erro    | `server_error`  | (ausente)            | texto do provedor                                   |
| Falha na troca do código | `server_error`  | `unexpected_failure` | `Unable to exchange external code: …`               |
| Falha ao ler o perfil    | `server_error`  | `unexpected_failure` | `Error getting user profile from external provider` |

## Para teste automático

`client.mjs` faz a ida e volta sem navegador: `signIn(labStatus(), "google", { email }, { outcome })`. `labStatus` e `psql` vêm de `lab.mjs`.

## Por que não chega à produção

- Fica fora de `apps/`, está no `.vercelignore` e nenhum código do produto o importa (há teste).
- Recusa rodar com `NODE_ENV=production` ou na Vercel, escuta só neste computador, só devolve para um Auth local e só aceita e-mail de teste.
- O Auth da nuvem não tem como apontar para cá: os endereços falsos existem só na configuração gerada em `/tmp/otto-lab-social`.

O que ele não prova: o Google e o GitHub de verdade.
