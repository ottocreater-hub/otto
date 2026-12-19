# Specs de telas do Dino

**Versão:** 1.0 · **Autora:** Marina (Product Designer Lead) · **Data:** 14/12/2026
**Para:** Pedro (implementação), Helena (revisão), Fernando (aprovação com o dono)
**Base:** [marca-e-design-system.md](../marca-e-design-system.md) (aprovado em 14/12), [especificacao-mvp.md](../../especificacao-mvp.md) seção 9, [planos/semana-1.md](../../planos/semana-1.md).

## Ordem de leitura e de implementação

| # | Arquivo | Telas | Quando o Pedro usa |
|---|---|---|---|
| 0 | [00-fundacao.md](00-fundacao.md) | Tokens, fontes, ajustes nos componentes shadcn, componentes do Dino, mapas de status e de erro | **Antes de tudo.** Base de todas as outras |
| 1 | [01-auth.md](01-auth.md) | Login, cadastro, "check your inbox", esqueci a senha, nova senha | P2 (passada visual sobre o que já está na `main`) |
| 2 | [02-landing.md](02-landing.md) | Landing (desktop e mobile) | Semana 3, ou antes se o dono quiser a lista de espera |
| 3 | [03-dashboard.md](03-dashboard.md) | Dashboard e casca do app (header) | P3 |
| 4 | [04-nova-analise.md](04-nova-analise.md) | Novo projeto / nova análise | P3 |
| 5 | [05-projeto-e-execucao.md](05-projeto-e-execucao.md) | Página do projeto e execução do scan (progresso) | P3 |
| 6 | [06-relatorio.md](06-relatorio.md) | Relatório (versão semana 1 e versão completa) | P3 (semana 1) e semana 2–3 (achados) |
| 7 | [07-configuracoes.md](07-configuracoes.md) | Configurações (perfil, dados, exclusão) | Semana 3 |

Cada spec traz: rota, objetivo, layout desktop e mobile (com esboço), componentes shadcn pelo nome, tokens Tailwind, textos finais em inglês, todos os estados (vazio, carregando, erro, "Dino couldn't test") e critérios de aceite visual.

## Convenções

- **Textos entre aspas são finais.** Copie exatamente. Se um texto precisar mudar, a Marina decide.
- **Classes Tailwind são obrigatórias** quando escritas; quando a spec diz só o token (ex.: `text-muted-foreground`), use esse token e não uma cor solta. **Nunca** use hex no JSX.
- **Componentes:** nome do shadcn em `CódigoAssim` (ex.: `Card`, `CardHeader`). Os do Dino estão em `00-fundacao.md` seção 4.
- **Larguras de teste:** 375, 768, 1280 e 1440 px. Tudo deve funcionar em 375 px sem rolagem horizontal.
- **Breakpoints:** padrão do Tailwind. "Mobile" = abaixo de `md` (768). "Desktop" = `lg` (1024) para cima.
- **Tema:** landing sempre escura; auth e app seguem o sistema do usuário (claro ou escuro). Teste as duas.
- **Movimento:** todo `animate-*` precisa de `motion-reduce:animate-none`.
- **Acessibilidade:** foco visível em tudo (`focus-visible:ring-3 ring-ring/50`, já vem no shadcn), ordem de tab igual à visual, ícone nunca sozinho (sempre texto ou `aria-label`), status com `role="status"`, erro com `role="alert"`.
- **Evidência é texto puro.** Nada de `dangerouslySetInnerHTML` em console, URL, título de página ou mensagem do worker.

## Mapa de rotas

| Rota | Grupo | Spec |
|---|---|---|
| `/` | `(marketing)` | 02 |
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | `(auth)` | 01 |
| `/dashboard` | `(app)` | 03 |
| `/projects/new` | `(app)` | 04 |
| `/projects/[projectId]` | `(app)` | 05 |
| `/scans/[scanId]` | `(app)` | 05 (em andamento) e 06 (terminado) |
| `/settings` | `(app)` | 07 |

## Assets

- Poses do mascote: `docs/design/mascote/poses/dino-{hero,empty,scanning,found-bug,couldnt-test,no-issues}.webp` (e `.png`). Copiar os `.webp` para `apps/web/public/brand/`.
- Ícone e favicon: `docs/design/mascote/icone/`. Onde cada arquivo entra está em `00-fundacao.md` seção 1.
