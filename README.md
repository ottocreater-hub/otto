# Otto

**O seu assistente de rotina para criadores de conteúdo.** Planeje vídeos e posts num quadro e num calendário, escreva roteiros num editor estilo Notion e deixe o Claude organizar a semana por você.

🌐 **Site:** https://useotto.vercel.app
📄 **Licença:** [AGPL-3.0](LICENSE)

> English summary below.

## O que o Otto faz

- **Quadro de conteúdos:** cada ideia vira um card que anda pelas etapas (ideia, roteiro, gravação, edição, publicado).
- **Calendário e "Hoje":** veja o que precisa gravar e publicar hoje e nos próximos dias.
- **Página do card:** roteiro em Markdown com editor estilo Notion, imagens, redes (TikTok, YouTube, Instagram, X, LinkedIn) e datas de gravação e publicação.
- **Conector do Claude (MCP):** o Claude lê e cria seus cards, planeja a semana e anexa imagens.
- **Três idiomas:** português, inglês e espanhol.

## Rodar localmente

Requisitos: Node 22, pnpm (via Corepack), Docker (para o Supabase local).

```bash
corepack enable
pnpm install
npx supabase start            # banco local (Docker)
pnpm env:local                # gera apps/studio/.env.local só com valores públicos
pnpm dev                      # http://localhost:3000
```

Antes de abrir um PR:

```bash
pnpm check                    # lint + typecheck + testes
pnpm build                    # build do site
```

Nunca versione arquivos `.env*` (só `.env.example`) e nunca coloque chaves secretas em variáveis `NEXT_PUBLIC_*`.

## Estrutura

| Pasta                              | O que é                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `apps/studio`                      | O site do Otto (Next.js, Tailwind, shadcn/ui, next-intl) |
| `apps/mcp`                         | Conector do Claude (servidor MCP via stdio)              |
| `packages/shared`                  | Tipos, schemas e regras compartilhadas                   |
| `supabase`                         | Migrations, políticas de acesso (RLS) e testes do banco  |
| `apps/web`, `apps/worker`, `infra` | Código legado da primeira versão do projeto              |
| `docs`                             | Documentação interna (em português)                      |

## Como contribuir

Toda ajuda é bem-vinda! Leia o [guia de contribuição](CONTRIBUTING.md). Em resumo:

1. Correções, textos, traduções e documentação: abra um PR direto.
2. Funcionalidades novas: abra primeiro uma issue e espere o rótulo `approved`.
3. Todo PR é revisado e aprovado pelo mantenedor antes de entrar.

Dúvidas e ideias vão para as [Discussions](https://github.com/ottocreater-hub/otto/discussions). Falhas de segurança **não** vão em issue pública: veja [SECURITY.md](SECURITY.md).

Ao participar, você concorda com o [Código de Conduta](CODE_OF_CONDUCT.md).

## Créditos

Ícones: [Solar Icons](https://www.figma.com/community/file/1166831539721848736), por 480 Design ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Os títulos do editor, as setas duplas e o indicador de carregamento são desenhos próprios no mesmo traço.

---

## English summary

Otto is a routine assistant for content creators: a board and calendar for videos and posts, a Notion-style Markdown script editor, and a Claude (MCP) connector that plans your week.

- **Run locally:** `corepack enable && pnpm install && npx supabase start && pnpm env:local && pnpm dev`.
- **Contribute:** bug fixes, docs and translations are welcome as direct PRs. New features need an issue labeled `approved` first. Every PR is reviewed and approved by the maintainer. See [CONTRIBUTING.md](CONTRIBUTING.md).
- **Security:** report privately, see [SECURITY.md](SECURITY.md).
- **Icons:** [Solar Icons](https://www.figma.com/community/file/1166831539721848736) by 480 Design, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **License:** [GNU AGPL-3.0](LICENSE). If you run a modified version as a public service, you must share your changes under the same license.
