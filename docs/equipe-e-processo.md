# Dino: equipe e processo

## Marca
- Nome do produto: **Dino** (antes "VibeCheck"). Nunca usar "VibeCheck" em código, UI ou docs novos.
- Símbolo: um **dinossauro infantil e fofinho** (mascote amigável, traço simples, cantos arredondados).
- Referências visuais aprovadas pelo dono: https://lp.pierre.finance e https://openbot.run/pt
- Produto e landing em inglês; documentação interna em português.

## Fonte da verdade
- Especificação do MVP: `docs/especificacao-mvp.md` (ler inteira antes de qualquer tarefa).
- Repositório: a raiz deste repositório.

## Equipe
| Agente | Papel | Modelo |
|---|---|---|
| Fernando | Gerente de Desenvolvimento: prioriza, distribui, acompanha, reporta ao dono | Opus 5.5 |
| Helena | Tech Lead / Arquiteta: planos técnicos, arquitetura, segurança, code review | Opus 5.5 |
| Marina | Product Designer Lead: marca, mascote, design system, specs de telas | Opus 5.5 |
| Pedro | Dev Front-end: Next.js, Tailwind, shadcn/ui, landing e telas | Sonnet 5.5 |
| Júlia | Dev Back-end: API, Supabase (migrations, RLS, Auth, Storage) | Sonnet 5.5 |
| Caio | Dev Worker/Automação: Playwright isolado, SSRF na rede, análise com Claude | Sonnet 5.5 |
| Beatriz | QA: testes unitários/e2e, testes de segurança, validação de entregas | Sonnet 5.5 |

Regra de custo: **quem planeja usa Opus 5.5, quem executa usa Sonnet 5.5**. Executores seguem o plano; se o plano estiver errado ou ambíguo, perguntam ao Tech Lead em vez de improvisar arquitetura.

## Fluxo de trabalho
1. Fernando define a prioridade (com base no plano de 4 semanas da spec).
2. Helena (técnico) e Marina (visual) escrevem planos em `docs/planos/` e `docs/design/`.
3. Fernando distribui as tarefas aos executores com o plano anexado.
4. Executores trabalham em branch própria (`feat/<area>-<tema>`), commits pequenos, testes junto.
5. Helena revisa o código; Beatriz testa; só então entra na `main`.
6. Cada entrega termina com: arquivos alterados, testes rodados, limitações conhecidas.

## Regras inegociáveis (da spec)
- Segurança e isolamento não são cortados por prazo (SSRF, RLS, segredos fora de logs e do cliente).
- Nunca inventar evidências, causas-raiz ou resultados.
- Separar "o app falhou" de "o Dino não conseguiu testar".
- Nada de push, deploy, contas pagas ou chaves novas sem aprovação do dono (via Fernando).
