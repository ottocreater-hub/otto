# Otto

**O assistente de rotina para quem cria conteúdo.** O Otto organiza vídeos e posts em um quadro e em um calendário, da ideia até a publicação. O Claude pode montar e arrumar tudo por você.

Funciona no navegador e no app para Mac e Windows. É grátis e tem o código aberto.

🌐 **Site:** https://useotto.vercel.app
📄 **Licença:** [AGPL-3.0](LICENSE)

> English summary below.

## O que o Otto faz

**Planejar**

- **Quadro:** cada conteúdo é um cartão que passa por ideia, roteiro, gravação, edição e publicado.
- **Hoje:** o que gravar, o que publicar e o que está atrasado.
- **Calendário:** a semana e o mês, com dia e hora de cada post.
- **Séries:** para conteúdos que se repetem. O Otto cria os cartões da próxima semana.
- **Lembretes:** avisam antes de publicar, com o Otto aberto.

**Criar**

- **Cartão completo:** gancho, roteiro, legenda, notas e até 10 imagens.
- **Editor de roteiro:** títulos, listas e citações, no estilo do Notion, guardados em Markdown.
- **Modelos:** quatro prontos, e você pode salvar os seus.
- **Modo gravação:** o roteiro rola na tela em letra grande enquanto você grava.
- **Várias redes:** cria um cartão com o mesmo conteúdo para TikTok, YouTube, Instagram, X e LinkedIn.

**Acompanhar**

- **Resultados e Números:** você anota os números de cada post e compara por rede, série ou modelo.

**Usar com o Claude**

- **Conector (MCP):** o Claude lê, cria e move seus cartões e anexa imagens. Ele só alcança os seus cartões e não consegue excluir.

**O que ele não faz:** não publica nas redes, não busca os números sozinho, não funciona sem internet e não avisa com o Otto fechado.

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

| Pasta             | O que é                                                  |
| ----------------- | -------------------------------------------------------- |
| `apps/studio`     | O site do Otto (Next.js, Tailwind, shadcn/ui, next-intl) |
| `apps/desktop`    | O app para Mac e Windows (Electron)                      |
| `apps/mcp`        | Conector do Claude (servidor MCP via stdio)              |
| `packages/shared` | Tipos, schemas e regras compartilhadas                   |
| `supabase`        | Migrations, políticas de acesso (RLS) e testes do banco  |
| `docs`            | Documentação interna (em português)                      |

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

Otto is a routine assistant for content creators: a board and calendar for videos and posts, a Notion-style Markdown script editor, series, templates, a teleprompter, post results, and a Claude (MCP) connector that plans your week. It runs in the browser and as a Mac and Windows app, in Portuguese, English and Spanish. It does not publish to social networks for you.

- **Run locally:** `corepack enable && pnpm install && npx supabase start && pnpm env:local && pnpm dev`.
- **Contribute:** bug fixes, docs and translations are welcome as direct PRs. New features need an issue labeled `approved` first. Every PR is reviewed and approved by the maintainer. See [CONTRIBUTING.md](CONTRIBUTING.md).
- **Security:** report privately, see [SECURITY.md](SECURITY.md).
- **Icons:** [Solar Icons](https://www.figma.com/community/file/1166831539721848736) by 480 Design, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **License:** [GNU AGPL-3.0](LICENSE). If you run a modified version as a public service, you must share your changes under the same license.
