# Dino: marca e design system base

**Versão:** 1.0 (aprovada pelo dono em 14/12/2026)
**Autora:** Marina (Product Designer Lead)
**Data:** 14/12/2026
**Para quem:** Pedro (implementação front), Helena (revisão), Fernando (aprovação com o dono)

> Este documento define a direção visual. Não é código final: os tokens da seção 7 estão prontos para colar no `globals.css` quando o projeto Next.js existir. Itens que antes estavam marcados como **[APROVAR]** foram decididos em 14/12 (ver "Decisão do dono" abaixo).

> **Decisão do dono (14/12/2026, via Fernando):**
> - Mascote: **A "Sprout"** é o personagem; **C "Icon"** é o favicon e o ícone do app. **B "Hatchling" foi descartada** (pode voltar só como ilustração de onboarding, sem prancheta).
> - Paleta (seção 3), fontes (seção 4) e headline 1 (seção 9) **aprovadas**.
> - Assets finais: seção 11. Specs de telas: `docs/design/telas/`.

---

## 1. O que aprendemos com as referências

As duas referências que o dono gosta têm o mesmo esqueleto: **fundo escuro, um único acento de cor, títulos enormes com letras apertadas e o próprio produto como herói da página**. Usamos o esqueleto; não copiamos cor, logo, fonte exata nem ilustração de nenhuma.

| Aspecto | lp.pierre.finance | openbot.run/pt | O que o Dino leva |
|---|---|---|---|
| Fundo | Quase preto frio (`#09090B`) | Grafite (`#1A1A1A`) com brilho roxo | Quase preto com leve tom verde (`#0B0E0C`) |
| Acento | Um só, limão neon, só no CTA | Lilás no ícone + brilho de luz | Um só: verde Dino, no CTA e no mascote |
| Títulos | Geist 60px, peso 400, tracking -0.03em | Inter 104px, peso 500, tracking -0.065em | Display grande (56–88px), peso 600, tracking -0.04em |
| Navegação | Barra flutuante em pílula com borda fina | Barra em pílula, botão claro + botão escuro | Igual em espírito: pílula flutuante, borda 1px |
| Botões | Pílula; primário colorido com texto escuro | Pílula; primário branco, secundário contorno | Pílula na landing; primário verde com texto escuro |
| Cards | Raio 24px, borda 1px `#27272A`, sem sombra | Raio 12px, borda interna 8% branco | Raio 20–24px, borda 1px, sem sombra no escuro |
| Herói | Celular com conversa "digitando" ao vivo | Prévia interativa do app (dá para clicar) | Relatório do Dino ao vivo: URL digitada, achados surgindo |
| Personalidade | Agentes com nome e humor (Sherlock, Julius) | Logo vira ícone dentro do título; "faça o agente sorrir" | O mascote dentro do título e reagindo à página |
| Ritmo | Seções curtas, uma ideia por tela, muito respiro | Blocos com título curto + 1 frase | Uma ideia por seção, 96–128px entre seções |
| Movimento | Texto que digita, abas numeradas, marquee de mídia | Brilho, cabos e botões que respondem | Digitação, achados entrando um a um, Dino piscando |
| Tom | Curto, confiante, segunda pessoa ("Você vive.") | Direto, explica o que faz | Curto, honesto, amigo técnico |

**Resumo:** o que torna as duas boas é a **contenção** (uma cor, uma fonte, muito espaço) somada a **um toque de brincadeira** (personagens, interação). O Dino segue a mesma receita: interface sóbria e o mascote como o toque de brincadeira.

---

## 2. Conceito do mascote

### Quem é o Dino
Um **filhote de dinossauro (tipo T-rex bebê)**, gordinho, curioso e prestativo. Ele é o "testador" que fuça o app do usuário com uma lupa antes dos clientes chegarem. Nunca é bravo nem assustador: quando acha um bug, fica animado por ter ajudado, não acusa ninguém.

### Anatomia (regras fixas)
- **Forma:** cabeça grande (cerca de 45% da altura), corpo em forma de pera, sem ângulos agudos.
- **Cor:** corpo verde Dino `#52D07D` com contorno verde escuro `#0F3D21` (2–3px em 128px); barriga creme `#FFE8B0`; espinhos das costas em verde claro `#ADECC2`, arredondados.
- **Rosto:** olhos redondos pretos com 1 ponto de luz branco; bochechas coral `#FF8A7A`; sorriso pequeno.
- **Braços:** curtinhos (piada visual do T-rex), quase sempre segurando um objeto.
- **Objeto-assinatura:** a **lupa**. É o que liga o mascote ao trabalho de QA.
- **Proibido:** dentes afiados, sangue, cara de raiva, realismo, gradientes fortes, mudar a cor do corpo por estado.

### Usos e poses

| Uso | Pose | Onde aparece |
|---|---|---|
| **Logo / ícone** | Só a cabeça espiando de baixo, 3 espinhos, olhos e bochechas (ver proposta C) | Favicon, app icon, avatar, navbar ao lado do wordmark |
| **Herói da landing** | Em pé, segurando a lupa diante do olho (proposta A) | Landing, onboarding, redes sociais |
| **Estado vazio** | Sentado, com a lupa no colo, olhando para uma caixa vazia | Dashboard sem projetos: *"No scans yet. Give Dino a URL to sniff around."* |
| **Carregando / rodando** | Andando de lado com a lupa abaixada, farejando; animação em loop de 3 quadros | Tela de execução, estados `running` e `analyzing` |
| **Achou bug** | Apontando com a lupa para um besourinho (bug) | Cabeçalho do relatório quando há achados |
| **Erro do sistema** (o Dino não conseguiu testar) | Sentado, confuso, segurando um cabo desconectado, gotinha de suor | Estado `failed`. **Nunca** usar a pose "achou bug" aqui |
| **Sem achados** | Sorrindo, polegar para cima, mas com a lupa ainda na mão | Relatório sem achados, junto do aviso de limites |

> Regra de UX ligada à spec: "o app falhou" e "o Dino não conseguiu testar" têm **poses e cores diferentes** (bug = besouro + cor de severidade; falha do sistema = cabo solto + roxo "inconclusive").

### Wordmark
`dino` em minúsculas, fonte **Fredoka SemiBold** (Google Fonts, arredondada), cor `--foreground`, com o ícone à esquerda. O pingo do "i" pode virar um espinho verde só no logo grande (não em tamanho pequeno).

### Propostas geradas (✓ decidido: A personagem, C ícone, B descartada)

| Arquivo | Conceito | Forças | Fraquezas |
|---|---|---|---|
| `docs/design/mascote/proposta-a-sprout.png` | **Sprout:** T-rex bebê em pé com a lupa no olho | Conta o produto em 1 segundo (QA = lupa); funciona em fundo claro e escuro; fácil de posar | Mais detalhes, precisa de versão simplificada para ícone |
| `docs/design/mascote/proposta-b-hatchling.png` | **Hatchling:** filhote saindo do ovo, com prancheta e check | Metáfora forte ("seu app acabou de nascer"); muito fofo | Prancheta com check sugere "aprovado", o que contradiz a regra de não prometer garantia; verde-água se afasta da paleta |
| `docs/design/mascote/proposta-c-icon.png` | **Icon:** cabeça geométrica espiando num quadrado escuro | Legível em 16px; ótimo favicon e app icon | Sozinho não conta a história de QA |

**Recomendação da Marina:** **A como personagem + C como ícone** (mesma cor e mesmas bochechas, ou seja, uma família só). B fica como ilustração especial para o onboarding ("first scan"), trocando a prancheta por uma lupa. Antes de ir para produção, o mascote escolhido deve ser **redesenhado em vetor (SVG)**, pois as imagens geradas são só referência.

---

## 3. Paleta (✓ aprovada)

### Marca

| Token | Hex | Uso |
|---|---|---|
| `dino-50` | `#EEFBF2` | Fundos de destaque no tema claro |
| `dino-100` | `#D5F6DF` | Hover suave, badges claros |
| `dino-200` | `#ADECC2` | Espinhos do mascote, bordas de foco claras |
| `dino-300` | `#7EDF9F` | Ilustração |
| `dino-400` | `#52D07D` | Corpo do mascote; primário no tema escuro (`#3DD672` no botão) |
| `dino-500` | `#2FBF62` | **Primário** (botões, CTA) com texto escuro |
| `dino-600` | `#22A04F` | Hover do primário |
| `dino-700` | `#1C7F41` | Links e texto verde no tema claro |
| `dino-800` | `#1A6437` | Pressionado |
| `dino-900` | `#0F3D21` | Contorno do mascote |
| `dino-950` | `#06230F` | Texto sobre o primário |

### Apoio (só ilustração e detalhes, nunca botões)

| Token | Hex | Uso |
|---|---|---|
| `belly` | `#FFE8B0` | Barriga do mascote, destaques de marca-texto |
| `sun` | `#FFC94A` | Estrelinhas, "new", destaque pontual no escuro |
| `blush` | `#FF8A7A` | Bochechas, detalhes fofos |

### Neutros (levemente esverdeados para casar com o mascote)

| Papel | Claro | Escuro |
|---|---|---|
| Fundo | `#FAFAF7` | `#0B0E0C` |
| Card | `#FFFFFF` | `#131714` |
| Muted / secundário | `#F1F3EE` | `#1A1F1C` |
| Borda | `#E3E7E1` | `#262C28` |
| Texto | `#111412` | `#F4F6F3` |
| Texto secundário | `#5C655F` | `#9BA59E` |

### Severidade e status (relatório)

| Token | Fundo claro | Texto claro | Fundo escuro | Texto escuro | Ícone (lucide) |
|---|---|---|---|---|---|
| `critical` | `#FEF2F2` | `#B91C1C` | `#2A1414` | `#FCA5A5` | `octagon-alert` |
| `high` | `#FFF7ED` | `#C2410C` | `#2A1A0E` | `#FDBA74` | `triangle-alert` |
| `medium` | `#FEFCE8` | `#A16207` | `#26220C` | `#FDE047` | `circle-alert` |
| `low` | `#EFF6FF` | `#1D4ED8` | `#0F1B2E` | `#93C5FD` | `info` |
| `info` | `#F4F4F5` | `#52525B` | `#1E1F22` | `#D4D4D8` | `message-circle` |
| `passed` | `#EEFBF2` | `#1C7F41` | `#0F2416` | `#7EDF9F` | `circle-check` |
| `skipped` | `#F4F4F5` | `#52525B` | `#1E1F22` | `#D4D4D8` | `circle-minus` |
| `inconclusive` / falha do sistema | `#F5F3FF` | `#6D28D9` | `#1D1630` | `#C4B5FD` | `unplug` |

Regras:
- Severidade **sempre** tem cor + ícone + texto (nunca só cor; acessibilidade para daltônicos).
- Falha do Dino usa **roxo**, nunca vermelho, para não parecer bug do app.
- Verde é cor da marca **e** de "passed". Tudo bem: "passou" = Dino feliz. Mas o texto nunca diz "safe" ou "production ready".

### Contraste verificado (WCAG, mínimo AA 4.5:1)

| Par | Contraste |
|---|---|
| Texto `#06230F` sobre primário `#2FBF62` | 6.97 ✓ |
| Link `#1C7F41` sobre fundo claro `#FAFAF7` | 4.83 ✓ |
| Texto secundário claro `#5C655F` sobre `#FAFAF7` | 5.77 ✓ |
| Texto secundário escuro `#9BA59E` sobre card `#131714` | 7.13 ✓ |
| Destructive `#DC2626` com texto branco | 4.83 ✓ |
| Severidades (todas, claro e escuro) | 4.76 a 12.1 ✓ |

> Atenção Pedro: **nunca** texto branco sobre o verde primário (contraste 2.4, reprova).

---

## 4. Tipografia

Todas gratuitas no Google Fonts e carregáveis com `next/font/google`.

| Papel | Fonte | Pesos | Por quê |
|---|---|---|---|
| Display (títulos da landing, H1/H2 do app) | **Bricolage Grotesque** | 600, 700 | Tem personalidade sem ser infantil; tracking apertado fica forte como nas referências |
| Interface e texto | **Figtree** | 400, 500, 600 | Geométrica e amigável, ótima leitura em tamanhos pequenos |
| Código, prompts, logs, URLs | **JetBrains Mono** | 400, 500 | Clara para prompts copiáveis e erros de console |
| Wordmark (só o logo) | **Fredoka** | 600 | Arredondada, combina com o mascote |

### Escala

| Token | Tamanho / altura de linha | Tracking | Fonte | Uso |
|---|---|---|---|---|
| `display-xl` | 88/88px (mobile 48/50) | -0.045em | Bricolage 600 | H1 da landing |
| `display-lg` | 64/66px (mobile 40/44) | -0.04em | Bricolage 600 | H2 de seção da landing |
| `h1` | 36/40px | -0.03em | Bricolage 600 | Título de página no app |
| `h2` | 24/32px | -0.02em | Bricolage 600 | Seções do relatório |
| `h3` | 18/26px | -0.01em | Figtree 600 | Título de card / achado |
| `body-lg` | 18/28px | -0.01em | Figtree 400 | Subtítulo da landing |
| `body` | 15/24px | 0 | Figtree 400 | Padrão do app |
| `sm` | 13/20px | 0 | Figtree 500 | Rótulos, badges, metadados |
| `mono` | 13/20px | 0 | JetBrains Mono 400 | Prompts, logs, URLs |

---

## 5. Raio, sombras, espaçamento e movimento

### Raio (`--radius: 0.75rem` = 12px, base do shadcn)

| Token | Valor | Uso |
|---|---|---|
| `rounded-sm` | 8px | Badges, inputs pequenos, checkboxes |
| `rounded-md` | 10px | Inputs, botões do app |
| `rounded-lg` | 12px | Popovers, dropdowns |
| `rounded-xl` | 16px | Cards do app |
| `rounded-2xl` | 24px | Cards e mockups da landing |
| `rounded-full` | 9999px | Botões CTA e navbar da landing, avatares |

### Sombras
- **Tema escuro:** sem sombra; profundidade por borda de 1px e fundo um tom mais claro (como nas duas referências).
- **Tema claro:**
  - `shadow-xs`: `0 1px 2px rgb(17 20 18 / 0.05)` (inputs, botões)
  - `shadow-sm`: `0 1px 3px rgb(17 20 18 / 0.06), 0 1px 2px rgb(17 20 18 / 0.04)` (cards)
  - `shadow-md`: `0 8px 24px -6px rgb(17 20 18 / 0.10)` (popovers, menus)
  - `shadow-lg`: `0 24px 48px -12px rgb(17 20 18 / 0.18)` (modais, mockup herói)
- **Brilho de marca (só landing, escuro):** `0 0 0 1px rgb(61 214 114 / 0.25), 0 8px 40px -8px rgb(61 214 114 / 0.45)` no CTA principal; atrás do herói, um gradiente radial `rgb(47 191 98 / 0.18)` desfocado (versão nossa do brilho do OpenBot, em verde).

### Espaçamento (base 4px, escala padrão do Tailwind)
- Dentro de componentes: 8, 12, 16px.
- Entre cards: 16px (mobile) / 24px (desktop).
- Padding de card: 20px (mobile) / 24px (desktop).
- Entre seções da landing: 64px (mobile) / 96px (tablet) / 128px (desktop).
- Container: landing `max-w-[1200px]`, app `max-w-[1120px]`, texto longo `max-w-[680px]`.
- Laterais: 20px (mobile), 32px (desktop).
- Breakpoints: padrão do Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280).

### Movimento
- Durações: 150ms (hover), 250ms (abrir/fechar), 400ms (entrada de seção).
- Curva: `cubic-bezier(0.22, 1, 0.36, 1)` (sai rápido, pousa suave).
- Assinaturas do Dino: piscar a cada ~4s no ícone; "farejar" em loop no estado `running`; achados entram um a um com 60ms de atraso entre eles; URL do herói digitada letra a letra.
- **Sempre** respeitar `prefers-reduced-motion` (desligar loops e digitação).

---

## 6. Componentes base (shadcn/ui)

| Componente | Variante Dino |
|---|---|
| `Button` | `default` verde com texto `dino-950`; `secondary` muted; `outline` borda 1px; `ghost`; `destructive`. Tamanho `lg` com `rounded-full` só na landing |
| `Badge` | Variantes extras: `critical`, `high`, `medium`, `low`, `info`, `passed`, `skipped`, `inconclusive` (cores da seção 3, sempre com ícone) |
| `Card` | `rounded-xl`, borda 1px; no escuro sem sombra |
| `Input` | Altura 40px, `rounded-md`; campo de URL da landing com 56px e botão embutido |
| `Progress` | Trilha muted, barra verde; o Dino pequeno anda sobre a barra no estado `running` |
| `Tabs`, `Accordion`, `Dialog`, `DropdownMenu`, `Tooltip`, `Sonner` (toast), `Skeleton` | Padrão do shadcn com os tokens abaixo |
| Bloco de prompt (novo, compor com `Card`) | Fundo muted, JetBrains Mono 13px, botão "Copy prompt" no canto superior direito, feedback "Copied" por 2s |

Ícones: **lucide-react** (já vem com o shadcn), traço 1.75px.

---

## 7. Tokens prontos (Tailwind v4 + shadcn/ui)

Para colar em `app/globals.css`. Modo escuro por classe `.dark` (o shadcn usa `next-themes`). **Landing em escuro por padrão; app segue o sistema do usuário.**

```css
@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

:root {
  --radius: 0.75rem;

  --background: #FAFAF7;
  --foreground: #111412;
  --card: #FFFFFF;
  --card-foreground: #111412;
  --popover: #FFFFFF;
  --popover-foreground: #111412;
  --primary: #2FBF62;
  --primary-foreground: #06230F;
  --secondary: #F1F3EE;
  --secondary-foreground: #111412;
  --muted: #F1F3EE;
  --muted-foreground: #5C655F;
  --accent: #EEFBF2;
  --accent-foreground: #1A6437;
  --destructive: #DC2626;
  --destructive-foreground: #FFFFFF;
  --border: #E3E7E1;
  --input: #E3E7E1;
  --ring: #2FBF62;
  --link: #1C7F41;

  --chart-1: #2FBF62;
  --chart-2: #3B82F6;
  --chart-3: #F59E0B;
  --chart-4: #F97316;
  --chart-5: #8B5CF6;

  --sidebar: #F6F7F3;
  --sidebar-foreground: #111412;
  --sidebar-primary: #2FBF62;
  --sidebar-primary-foreground: #06230F;
  --sidebar-accent: #EEFBF2;
  --sidebar-accent-foreground: #1A6437;
  --sidebar-border: #E3E7E1;
  --sidebar-ring: #2FBF62;

  /* Severidade e status: bg / fg */
  --sev-critical: #FEF2F2;     --sev-critical-fg: #B91C1C;
  --sev-high: #FFF7ED;         --sev-high-fg: #C2410C;
  --sev-medium: #FEFCE8;       --sev-medium-fg: #A16207;
  --sev-low: #EFF6FF;          --sev-low-fg: #1D4ED8;
  --sev-info: #F4F4F5;         --sev-info-fg: #52525B;
  --status-passed: #EEFBF2;    --status-passed-fg: #1C7F41;
  --status-skipped: #F4F4F5;   --status-skipped-fg: #52525B;
  --status-inconclusive: #F5F3FF; --status-inconclusive-fg: #6D28D9;

  /* Marca (ilustração) */
  --dino-body: #52D07D;
  --dino-outline: #0F3D21;
  --dino-belly: #FFE8B0;
  --dino-spike: #ADECC2;
  --dino-blush: #FF8A7A;
  --dino-sun: #FFC94A;
}

.dark {
  --background: #0B0E0C;
  --foreground: #F4F6F3;
  --card: #131714;
  --card-foreground: #F4F6F3;
  --popover: #131714;
  --popover-foreground: #F4F6F3;
  --primary: #3DD672;
  --primary-foreground: #06230F;
  --secondary: #1A1F1C;
  --secondary-foreground: #F4F6F3;
  --muted: #1A1F1C;
  --muted-foreground: #9BA59E;
  --accent: #15261B;
  --accent-foreground: #7EDF9F;
  --destructive: #F87171;
  --destructive-foreground: #1A0606;
  --border: #262C28;
  --input: #2E3530;
  --ring: #3DD672;
  --link: #7EDF9F;

  --chart-1: #3DD672;
  --chart-2: #60A5FA;
  --chart-3: #FBBF24;
  --chart-4: #FB923C;
  --chart-5: #A78BFA;

  --sidebar: #0F1310;
  --sidebar-foreground: #F4F6F3;
  --sidebar-primary: #3DD672;
  --sidebar-primary-foreground: #06230F;
  --sidebar-accent: #15261B;
  --sidebar-accent-foreground: #7EDF9F;
  --sidebar-border: #262C28;
  --sidebar-ring: #3DD672;

  --sev-critical: #2A1414;     --sev-critical-fg: #FCA5A5;
  --sev-high: #2A1A0E;         --sev-high-fg: #FDBA74;
  --sev-medium: #26220C;       --sev-medium-fg: #FDE047;
  --sev-low: #0F1B2E;          --sev-low-fg: #93C5FD;
  --sev-info: #1E1F22;         --sev-info-fg: #D4D4D8;
  --status-passed: #0F2416;    --status-passed-fg: #7EDF9F;
  --status-skipped: #1E1F22;   --status-skipped-fg: #D4D4D8;
  --status-inconclusive: #1D1630; --status-inconclusive-fg: #C4B5FD;
}

@theme inline {
  --font-sans: var(--font-figtree), ui-sans-serif, system-ui, sans-serif;
  --font-display: var(--font-bricolage), var(--font-figtree), sans-serif;
  --font-mono: var(--font-jetbrains-mono), ui-monospace, monospace;
  --font-logo: var(--font-fredoka), var(--font-figtree), sans-serif;

  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --radius-2xl: calc(var(--radius) + 12px);

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-link: var(--link);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  --color-sev-critical: var(--sev-critical);
  --color-sev-critical-fg: var(--sev-critical-fg);
  --color-sev-high: var(--sev-high);
  --color-sev-high-fg: var(--sev-high-fg);
  --color-sev-medium: var(--sev-medium);
  --color-sev-medium-fg: var(--sev-medium-fg);
  --color-sev-low: var(--sev-low);
  --color-sev-low-fg: var(--sev-low-fg);
  --color-sev-info: var(--sev-info);
  --color-sev-info-fg: var(--sev-info-fg);
  --color-status-passed: var(--status-passed);
  --color-status-passed-fg: var(--status-passed-fg);
  --color-status-skipped: var(--status-skipped);
  --color-status-skipped-fg: var(--status-skipped-fg);
  --color-status-inconclusive: var(--status-inconclusive);
  --color-status-inconclusive-fg: var(--status-inconclusive-fg);

  --color-dino-50: #EEFBF2;
  --color-dino-100: #D5F6DF;
  --color-dino-200: #ADECC2;
  --color-dino-300: #7EDF9F;
  --color-dino-400: #52D07D;
  --color-dino-500: #2FBF62;
  --color-dino-600: #22A04F;
  --color-dino-700: #1C7F41;
  --color-dino-800: #1A6437;
  --color-dino-900: #0F3D21;
  --color-dino-950: #06230F;
  --color-belly: var(--dino-belly);
  --color-sun: var(--dino-sun);
  --color-blush: var(--dino-blush);

  --ease-dino: cubic-bezier(0.22, 1, 0.36, 1);
}

@layer base {
  * { @apply border-border outline-ring/50; }
  body { @apply bg-background text-foreground font-sans antialiased; }
  h1, h2 { @apply font-display; }
}
```

Fontes no `app/layout.tsx` (referência para o Pedro):

```ts
import { Bricolage_Grotesque, Figtree, JetBrains_Mono, Fredoka } from "next/font/google";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-bricolage" });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-figtree" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains-mono" });
const fredoka = Fredoka({ subsets: ["latin"], weight: ["600"], variable: "--font-fredoka" });
```

Uso dos badges: `bg-sev-critical text-sev-critical-fg`, `bg-status-inconclusive text-status-inconclusive-fg`, etc.

---

## 8. Tom de voz (inglês)

**Personalidade:** um amigo técnico que testou seu app antes de você postar no X. Curioso, honesto, um pouco brincalhão, nunca condescendente.

| Princípio | Do | Don't |
|---|---|---|
| **Honesto sobre limites** | "No issues found in the 24 checks we ran." | "Your app is bug-free!" |
| **Evidência antes de opinião** | "The Sign up button returned a 500 error. Screenshot below." | "Your backend seems broken." |
| **Sem culpa** | "Found 3 things worth fixing." | "Your app has 3 failures." |
| **Diferencia app e Dino** | "Dino couldn't reach your site, so nothing was tested." | "Scan failed." |
| **Linguagem simples** | "This page is wider than a phone screen." | "Horizontal overflow detected at 375px viewport." (vai nos detalhes técnicos, não no título) |
| **Brincadeira na medida** | Brincar em estados vazios e carregando | Brincar em erros, achados críticos ou cobrança |

### Microcopy dos estados

| Estado | Texto |
|---|---|
| `queued` | "In line. Dino is putting on its glasses." |
| `validating` | "Checking the URL and what we're allowed to test." |
| `running` | "Dino is sniffing around your app… 12 of 30 checks done." |
| `analyzing` | "Sorting what we found. Facts first, guesses never." |
| `completed` com achados | "Found 5 things worth a look. 1 critical." |
| `completed` sem achados | "Nothing broke in the checks we ran. That's not a guarantee. Here's what we didn't test." |
| `failed` | "Dino couldn't test your app." (o apoio por código fica na tela de falha, fundação §5.7) |
| `cancelled` | "Scan cancelled. Nothing was changed on your site." |
| Vazio (dashboard) | "No scans yet. Give Dino a URL to sniff around." |
| Botão de prompt | "Copy fix prompt" → "Copied. Paste it into Cursor or Claude Code." |

---

## 9. Headlines da landing (✓ aprovada a opção 1)

1. **"You built it with AI. Let Dino break it first."**
   Sub: "Paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one."
2. **"Find the bugs before your users do."**
   Sub: "QA for apps made with Lovable, Bolt, Replit, Cursor and Claude Code. Real browser, real evidence, fix prompts you can paste."
3. **"Paste a URL. Get the bugs, the proof, and the fix prompt."**
   Sub: "A first quality check before you launch your vibe-coded app. No test plans, no QA jargon."

**Recomendação da Marina:** opção 1 (é a frase da spec, curta e com o nome do mascote). Ideia de herói: o ícone do Dino **dentro** do título, no lugar de "Dino", piscando, e logo abaixo um campo de URL grande com o botão "Check my app".

---

## 10. Próximos passos de design
1. ~~Ícone em 16/32/180/512 px~~ feito (seção 11). Poses em PNG/WebP feitas; **vetor (SVG) das poses ainda falta** (seção 11).
2. ~~Specs de tela em `docs/design/telas/`~~ feito (landing, auth, dashboard, nova análise, execução, relatório, configurações).
3. Revisar o primeiro tema implementado pelo Pedro contra este documento.

---

## 11. Assets finais do mascote

### Ícone C (vetor limpo, feito à mão)
| Arquivo | Uso |
|---|---|
| `mascote/icone/dino-icon.svg` | Ícone do app (tile escuro `#0B0E0C`, raio 112/512) → `app/icon.svg` |
| `mascote/icone/dino-favicon.svg` | Versão simplificada para 16–32 px (sem brilho nos olhos, sem boca) |
| `mascote/icone/dino-mark.svg` | Só a cabeça, sem tile, para ficar ao lado do wordmark → componente `DinoMark` |
| `mascote/icone/favicon.ico` | 16/32/48 px → `app/favicon.ico` |
| `mascote/icone/png/` | `favicon-16/32/48`, `apple-touch-icon-180`, `icon-192`, `icon-512`, `icon-1024`, `icon-maskable-512` (área segura de 80%), `mark-256` |

### Personagem A, poses de uso (raster)
`mascote/poses/dino-{hero,empty,scanning,found-bug,couldnt-test,no-issues}.{webp,png}`: fundo transparente, 800×800, apoiadas na base, sombra de chão removida. Conferidas em fundo claro e escuro. Os originais 1254 px estão em `mascote/poses/_original/`.

### O que ainda falta (a geração de imagem não entrega SVG limpo)
1. **Poses em vetor (SVG):** as 6 poses são ilustrações geradas por IA em raster. Servem bem até ~400 px na tela, mas para impressão, animação e telas muito grandes é preciso redesenhar em vetor (ilustrador ou vetorização manual no Figma/Illustrator), seguindo a anatomia da seção 2. Estimativa: 1–2 dias de um ilustrador.
2. **Consistência fina entre poses:** proporções e espinhos variam um pouco de uma pose para outra (normal em imagem gerada). O vetor resolve.
3. **Animação "farejando" (3 quadros):** hoje a spec usa a pose `scanning` balançando por CSS. O loop de 3 quadros depende do vetor.
4. **Wordmark:** fica como componente React (`DinoMark` + "dino" em Fredoka 600), não como arquivo SVG, porque o SVG com texto depende da fonte instalada. Se precisarmos de um arquivo (redes sociais, imprensa), converter o texto em contorno num editor vetorial.
5. **Imagem Open Graph (1200×630)** da landing: feita em `mascote/og/og-1200x630.png` (fonte `og.html`).
