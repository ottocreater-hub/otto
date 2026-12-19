# 02 · Landing page

**Rota:** `/` (grupo `(marketing)`), **sempre no tema escuro** (ver [00-fundacao.md](00-fundacao.md) 2.3).
**Referências:** o esqueleto de lp.pierre.finance e openbot.run (fundo quase preto, uma cor de acento, título enorme, nav em pílula, o produto como herói). Não copie cor, fonte, ícone nem ilustração deles.
**Headline aprovada:** "You built it with AI. Let Dino break it first."

---

## 0. Regras da página

- Container: `mx-auto w-full max-w-[1200px] px-5 md:px-8`.
- Espaço entre seções: `py-16 md:py-24 lg:py-32`.
- Uma ideia por seção. Cada seção abre com **eyebrow + H2 + 1 frase**:
  - Eyebrow: `font-mono text-xs uppercase tracking-[0.14em] text-primary`.
  - H2: `font-display text-[40px] leading-[44px] md:text-[64px] md:leading-[66px] font-semibold tracking-[-0.04em] max-w-[18ch]`.
  - Frase: `mt-5 text-lg leading-7 text-muted-foreground max-w-[56ch]`.
- Cards: `rounded-2xl border bg-card`, sem sombra.
- Entrada das seções: `animate-in fade-in slide-in-from-bottom-4 duration-500 ease-dino`, disparada quando a seção entra na tela (IntersectionObserver, uma vez). `motion-reduce:animate-none`.
- **Dados de exemplo:** todo mock de relatório mostra o selo "Example" e usa um app fictício (`acme-notes.app`). Nenhum número de clientes, avaliações ou "X bugs found" inventado.
- Não cite marcas de terceiros com logo. Nomes em texto (Lovable, Bolt, Replit, Cursor, Claude Code) estão liberados, porque a spec os cita como público.

## Ordem das seções

| # | Seção | `id` (âncora) |
|---|---|---|
| 1 | Nav em pílula | |
| 2 | Herói com campo de URL | `top` |
| 3 | Relatório de exemplo (o produto como herói) | `demo` |
| 4 | Como funciona (3 passos) | `how-it-works` |
| 5 | O que o Dino verifica (6 categorias) | `checks` |
| 6 | Prova, não opinião (evidência + prompt) | `evidence` |
| 7 | Honesto por design (limites) | `honesty` |
| 8 | Preços (**escondida até o dono definir**) | `pricing` |
| 9 | FAQ | `faq` |
| 10 | CTA final | |
| 11 | Rodapé | |

---

## 1. Nav em pílula (`components/marketing/marketing-nav.tsx`)

### Desktop
```
        ┌───────────────────────────────────────────────────────────────┐
        │ [◉ dino]    How it works  Checks  FAQ        Log in [Check my app] │
        └───────────────────────────────────────────────────────────────┘
```
- `header` `fixed inset-x-0 top-4 z-50 px-5`.
- Pílula: `mx-auto flex h-14 max-w-[960px] items-center justify-between rounded-full border bg-background/70 pl-5 pr-2 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55`.
- Esquerda: `<Wordmark size="sm" />`.
- Centro (`hidden md:flex gap-1`): links `Button variant="ghost" size="sm" className="rounded-full text-muted-foreground hover:text-foreground"`: "How it works" (`#how-it-works`), "Checks" (`#checks`), "FAQ" (`#faq`). Rolagem suave com `scroll-behavior: smooth` só sem `prefers-reduced-motion`.
- Direita: "Log in" (`Button variant="ghost" size="lg" className="rounded-full"` → `/login`) e "Check my app" (`Button size="lg" className="rounded-full px-4"` → `#top`, foca o campo de URL).
- Com sessão ativa: troque os dois por "Open dashboard" (`Button size="lg" className="rounded-full"` → `/dashboard`). A checagem de sessão fica num componente dentro de `<Suspense>` (fallback: os botões de visitante).

### Mobile (abaixo de `md`)
```
┌─────────────────────────────┐
│ [◉ dino]       [Log in] [≡] │
└─────────────────────────────┘
```
- Mesma pílula, `max-w-none`. Direita: "Log in" (`ghost size="sm"`) e `Button variant="ghost" size="icon" aria-label="Open menu"` com `menu`.
- Menu: `Sheet side="top"` com `className="dark rounded-b-3xl"`: os 3 links em `text-lg` (h-12 cada), `Separator` e "Check my app" (`Button size="cta" className="w-full"`). Fecha ao clicar num link.

---

## 2. Herói

### Desktop (1280)
```
                    ┌──────────────────────────────────┐
                    │ ● New · QA for apps built with AI│   ← chip
                    └──────────────────────────────────┘

              You built it with AI.
              Let [◉] Dino break it first.

      Paste your app's URL. Dino clicks around like a real user
      and hands you the bugs, the proof, and a prompt to fix each one.

        ┌───────────────────────────────────────────────────────┐
        │ 🔗  https://your-app.com                 [Check my app →] │   ← 56px
        └───────────────────────────────────────────────────────┘
          Only test apps you own or have permission to test.

        Works with any public URL: Lovable, Bolt, Replit, Cursor,
                       Claude Code or hand-written.
```
- Seção: `relative overflow-hidden pt-40 pb-16 md:pt-48 md:pb-24 text-center`.
- **Fundo:** brilho verde atrás do título: `div` absoluto `left-1/2 top-24 size-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(47_191_98/0.18),transparent)] blur-3xl pointer-events-none`. Acrescente uma grade sutil: `bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)] opacity-40`.
- **Chip:** `Badge variant="outline" className="h-8 rounded-full px-3 gap-2 bg-card/60 text-sm font-medium text-muted-foreground"`, com um ponto `size-1.5 rounded-full bg-primary` e o texto "QA for apps built with AI". Sem link.
- **H1:** `mt-6 font-display text-[44px] leading-[46px] sm:text-[56px] sm:leading-[58px] lg:text-[88px] lg:leading-[88px] font-semibold tracking-[-0.045em] text-balance`.
  - Linha 1: "You built it with AI."
  - Linha 2: "Let [ícone] Dino break it first." O ícone é `DinoMark blink` dentro de um tile inline: `inline-flex align-[-0.12em] mx-[0.08em] size-[0.9em] items-center justify-center rounded-[0.22em] bg-card border`, com o mark ocupando `size-[0.72em]`. Ele fica **antes** da palavra "Dino" (como o ícone do OpenBot dentro do título).
  - A palavra "Dino" em `text-primary`.
- **Subtítulo:** `mx-auto mt-6 max-w-[620px] text-lg leading-7 md:text-xl md:leading-8 text-muted-foreground`: "Paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one."
- **Beta fechado:** enquanto o beta for fechado, o `WaitlistForm` substitui este campo no herói e no CTA final, e o botão da nav vira "Sign up". Textos e visual em [`textos/cadastro-beta-fechado.md`](../textos/cadastro-beta-fechado.md) §2 e §4.3.
- **Campo de URL (`components/marketing/hero-url-form.tsx`):** `<form>` `mx-auto mt-10 max-w-[600px]`.
  - `InputGroup className="h-14 rounded-full bg-card pl-2 pr-1.5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"`.
  - `InputGroupAddon` à esquerda: ícone `link` `size-5 text-muted-foreground`.
  - `InputGroupInput`: `type="url" name="url" inputMode="url" autoComplete="url" required placeholder="https://your-app.com" aria-label="Your app's URL" className="text-base"`.
  - `InputGroupAddon align="inline-end"`: `Button type="submit" size="cta" className="h-11 shadow-glow"` com "Check my app" e ícone `arrow-right` (`data-icon="inline-end"`).
  - **Ao enviar:** normalize (sem `https://`, acrescente). Navegue para `/projects/new?url=<encoded>`. O `proxy.ts` já manda quem não tem sessão para `/login?next=…`; depois do login a URL chega preenchida. Sem validação de servidor aqui; quem valida é a tela de novo projeto.
  - **Erro de cliente** (vazio ou inválido): texto abaixo, `mt-3 text-sm text-destructive`, `role="alert"`: "Enter your app's full address, like https://your-app.com."
- **Linha de permissão:** `mt-3 text-sm text-muted-foreground`: "Only test apps you own or have permission to test."
- **Linha "funciona com":** `mt-8 text-sm text-muted-foreground`: "Works with any public URL: Lovable, Bolt, Replit, Cursor, Claude Code or hand-written." Os nomes em `text-foreground/80 font-medium`.
- **Digitação do placeholder** (opcional, só sem `prefers-reduced-motion`): o placeholder alterna entre `https://your-app.com`, `https://my-saas.lovable.app`, `https://todo.replit.app`, digitando letra a letra (40 ms/letra, 2 s parado). Para quando o campo recebe foco.

### Mobile (375)
```
┌─────────────────────────┐
│  ● QA for apps built…   │
│                         │
│  You built it           │
│  with AI. Let [◉]       │
│  Dino break it first.   │
│                         │
│  Paste your app's URL.  │
│  Dino clicks around…    │
│                         │
│ ┌─────────────────────┐ │
│ │🔗 https://your-app  │ │  ← input 52px
│ └─────────────────────┘ │
│ [   Check my app  →   ] │  ← botão cta, w-full
│ Only test apps you own… │
└─────────────────────────┘
```
- Abaixo de `sm`, o botão sai de dentro do campo: renderize o `InputGroup` sem o botão (`h-13`) e um `Button size="cta" className="mt-3 w-full shadow-glow"` abaixo. Use `sm:hidden` / `hidden sm:flex` nos dois lugares; só um deles é `type="submit"` visível (o outro fica `hidden`, fora da árvore de acessibilidade).
- `pt-32`. Texto centralizado.

---

## 3. Relatório de exemplo (`#demo`)

O "produto como herói": uma janela de app mostrando o Dino terminando um scan. Fica logo abaixo do herói, sem título próprio.

### Desktop
```
┌──────────────────────────────────────────────────────────────────────┐  [Dino hero
│ ● ● ●   acme-notes.app                                    [Example]  │   espiando
├──────────────────────────────────────────────────────────────────────┤   do canto]
│  Report · acme-notes.app                       Completed · 2m 14s    │
│                                                                      │
│  ┌─Critical─┐ ┌─High─┐ ┌─Medium─┐ ┌─Low─┐     38 checks · 3 skipped   │
│  │    1     │ │  2   │ │   1    │ │  0  │                             │
│  └──────────┘ └──────┘ └────────┘ └─────┘                             │
│                                                                      │
│  ▸ [Critical] Sign up button returns a 500 error        /signup      │  ← entram
│  ▸ [High]     Pricing page is wider than a phone        /pricing     │    um a um
│  ▸ [High]     Contact form accepts an empty email       /contact     │
│  ▸ [Medium]   "Get started" link goes to a 404          /            │
│                                                                      │
│  ┌ Fix prompt ─────────────────────────────── [Copy prompt] ┐        │
│  │ On /signup, submitting a valid email and password…       │        │
│  └──────────────────────────────────────────────────────────┘        │
└──────────────────────────────────────────────────────────────────────┘
```
- Wrapper: `relative mx-auto mt-16 md:mt-20 max-w-[1080px]`.
- Janela: `rounded-2xl border bg-card overflow-hidden` + brilho atrás (`-inset-x-10 -top-10` radial verde 0.12).
- Barra: `h-11 border-b px-4 flex items-center gap-3`; 3 bolinhas `size-2.5 rounded-full bg-muted`; URL `font-mono text-xs text-muted-foreground`; à direita `Badge variant="outline"`: "Example".
- Corpo: `p-5 md:p-8`. Use os componentes reais (`SeverityBadge`, `CopyPromptBlock` em modo leitura), alimentados por um JSON estático em `components/marketing/demo-report.ts`. Os números do mock são os do esboço e combinam entre si (4 achados = 1 + 2 + 1 + 0).
- Contadores: 4 cards pequenos (`rounded-xl border bg-background p-4`), rótulo com `SeverityBadge` e número `font-display text-3xl`.
- Lista: `Item` do shadcn por achado (`variant="outline"`, `size="sm"`), badge + título `text-[15px] font-medium` + caminho `font-mono text-xs text-muted-foreground` à direita.
- **Animação** (sem `prefers-reduced-motion`): quando a janela entra na tela, os achados aparecem um a um (`animate-in fade-in slide-in-from-bottom-2`, atraso de 60 ms entre eles, começando 400 ms depois), e os contadores sobem de 0 ao valor em 600 ms. Com movimento reduzido: tudo estático já no estado final.
- **Mascote:** `DinoMascot pose="hero"` absoluto, `-right-6 -top-24 w-40 xl:-right-16 xl:w-52`, `hidden md:block`, por cima da borda da janela (z-10). É o "Dino espiando o relatório".
- Prompt de exemplo (texto completo, use exatamente):
  > On /signup, submitting a valid email and password shows a blank page, and the network log shows POST /api/signup returning 500. Expected: the account is created and the user sees a confirmation message. Reproduce it, find the cause in the code (don't assume), and fix only this issue. Add a test that covers this signup case, and don't change unrelated features.

### Mobile
- A janela vira `rounded-xl`, `p-4`. Contadores em `grid grid-cols-2 gap-2`. Na lista, o caminho vai para a linha de baixo. Mostre só os 3 primeiros achados.
- Sem mascote.

---

## 4. Como funciona (`#how-it-works`)

- Eyebrow "How it works". H2: "Three steps. No test plan." Frase: "You don't need to know QA. Dino does the clicking and tells you what it found in plain English."
- Grade: `mt-12 grid gap-4 md:grid-cols-3`. Cada passo é um card `rounded-2xl border bg-card p-6 md:p-8`:
  - Número: `font-mono text-sm text-primary` ("01", "02", "03").
  - Título: `mt-6 font-display text-2xl font-semibold tracking-[-0.02em]`.
  - Texto: `mt-2 text-muted-foreground`.
  - Ilustração pequena no topo do card (altura fixa `h-36`, `rounded-xl bg-background border`), descrita abaixo.

| # | Título | Texto | Ilustração do card |
|---|---|---|---|
| 01 | "Paste your URL" | "Any public address. Confirm it's yours or that you're allowed to test it." | Mini campo de URL com o cursor piscando (`animate-caret`) |
| 02 | "Dino clicks around" | "A real browser opens your app, follows links, fills forms with fake data and watches for errors." | `DinoMascot pose="scanning"` `w-28` com `animate-dino-bob` |
| 03 | "Get bugs, proof and fixes" | "Each issue comes with a screenshot, the steps to reproduce it and a prompt you can paste into your AI tool." | 2 linhas de achado com `SeverityBadge` |

Mobile: uma coluna, `gap-3`.

---

## 5. O que o Dino verifica (`#checks`)

- Eyebrow "What Dino checks". H2: "The stuff that breaks first." Frase: "Six kinds of checks, picked for apps that were built fast."
- Grade `mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3`. Cada célula `bg-card p-6 md:p-8` (a borda de 1 px vem do `gap-px`).
- Ícone num tile `size-10 rounded-lg bg-accent text-accent-foreground flex items-center justify-center` (ícones da fundação 5.4), título `mt-5 text-lg font-semibold`, texto `mt-1.5 text-[15px] text-muted-foreground`.

| Categoria | Título | Texto |
|---|---|---|
| `navigation` | "Pages and links" | "Pages that don't load, links that go nowhere, error pages your users would hit." |
| `auth` | "Sign up and login" | "Whether the sign up and login forms validate and reach the screen they should. Uses test accounts only, never yours." |
| `form` | "Forms" | "Required fields, obviously wrong input, and whether you get any feedback after submitting." |
| `responsive` | "Mobile layout" | "Pages wider than the screen, cut-off content and buttons you can't reach on a phone." |
| `ux` | "Usability" | "Buttons that do nothing, empty screens and error messages nobody can understand." |
| `console_network` | "Errors and network" | "JavaScript errors, failed requests and broken resources, captured while Dino browses." |

Abaixo da grade, `mt-6 text-sm text-muted-foreground`: "Dino never makes real payments, sends real messages or deletes data."

---

## 6. Prova, não opinião (`#evidence`)

### Desktop: duas colunas `grid lg:grid-cols-2 gap-12 items-center`
- **Esquerda:** eyebrow "Evidence first". H2: "Proof, not opinions." Frase: "Every issue shows what Dino saw: the screenshot, the console error, the failed request. Then a fix prompt that sticks to the facts."
  - Lista `mt-8 space-y-4`, cada item com `circle-check` `size-5 text-primary`:
    - "Screenshots with password, email and card fields masked"
    - "Steps to reproduce, written like a person would"
    - "Fix prompts that never guess the root cause"
    - "Clear labels for what Dino saw vs. what AI suggests"
- **Direita:** card `rounded-2xl border bg-card p-5`, um achado aberto (mock "Example"):
  - Topo: `SeverityBadge critical` + "Sign up button returns a 500 error" (`text-lg font-semibold`) + badge de origem "Observed" (`eye`).
  - Screenshot fictício: retângulo `aspect-[16/10] rounded-lg border bg-background` com um mini formulário desenhado em CSS e a área de senha mascarada (`bg-muted`). **Não** use print real de site de terceiros.
  - Bloco "Network": `font-mono text-xs` "POST /api/signup → 500".
  - `CopyPromptBlock` com o prompt da seção 3.

### Mobile
Uma coluna; o card vem depois do texto.

---

## 7. Honesto por design (`#honesty`)

- Centralizado. `DinoMascot pose="no-issues"` `w-36 md:w-44 mx-auto`.
- Eyebrow "Honest by design". H2: "A clean report isn't a guarantee. We'll say so." Frase: "Dino tells you exactly what it tested, what it skipped and why. No 'production ready' badges."
- 3 cards `mt-12 grid gap-4 md:grid-cols-3`, `rounded-2xl border bg-card p-6 text-left`:

| Ícone | Título | Texto |
|---|---|---|
| `list-checks` | "What we didn't test" | "Every report lists the checks that didn't run and the reason." |
| `unplug` (em `text-status-inconclusive-fg`) | "Our failures aren't your bugs" | "If Dino couldn't reach your app, it says so in purple, not as a bug in your code." |
| `shield-check` | "Only apps you're allowed to test" | "You confirm you own the app or have permission. Private and internal addresses are blocked." |

---

## 8. Preços (`#pricing`): **escondida**

A spec manda mostrar preços "quando definidos", e os da seção 10 ainda são hipótese. Deixe o componente pronto atrás de uma constante `SHOW_PRICING = false` e fora do menu. Layout, para quando o dono aprovar valores:
- 4 cards em `md:grid-cols-2 lg:grid-cols-4`, o recomendado com `border-primary` e `Badge` "Most popular".
- Card: nome (`text-lg font-semibold`), preço (`font-display text-5xl`), período (`text-muted-foreground`), limite ("5 scans"), botão `cta` em largura total (primário só no recomendado; os outros `variant="outline"`).
- Os valores **não** entram no código até aprovação.

---

## 9. FAQ (`#faq`)

- `grid lg:grid-cols-[1fr_1.4fr] gap-12`. Esquerda: eyebrow "FAQ" e H2 "Questions, answered." Direita: `Accordion type="single" collapsible`, cada `AccordionItem` com `border-b`, gatilho `py-5 text-left text-lg font-medium`, conteúdo `pb-5 text-muted-foreground leading-7`.

| Pergunta | Resposta |
|---|---|
| "What kind of apps can Dino test?" | "Any web app with a public URL. It was made for apps built with tools like Lovable, Bolt, Replit, Cursor and Claude Code, but it works the same on hand-written apps." |
| "Will Dino change anything on my site?" | "Dino uses fake data and avoids anything irreversible: no real payments, no real messages, no deleting data. Still, point it at a staging or test version if you can." |
| "Does a clean report mean my app has no bugs?" | "No. It means Dino found no problems in the checks it ran. Every report lists what wasn't tested so you know where to look next." |
| "Is Dino a security audit?" | "No. Dino doesn't do penetration testing or certify security, privacy or accessibility. It finds bugs a real user would run into." |
| "Do I need to give Dino my password?" | "No. Never give Dino the login of a real or production account. If you want the login flow tested, use a throwaway test account." |
| "What happens to the screenshots?" | "Password, email and card fields are masked before the screenshot is saved, and screenshots are deleted after 30 days." |
| "Can I test a site I don't own?" | "Only with the owner's explicit permission. Dino asks you to confirm this before every new project." |

> Nota: a resposta de credenciais de teste depende da feature 4.2 da spec. Se ela não estiver no lançamento, troque por: "No. Dino doesn't log in to your app yet, and the report says so."

---

## 10. CTA final

```
┌────────────────────────────────────────────────────────────┐
│                     [Dino hero, w-40]                      │
│           Let Dino break it before your users do.          │
│   [ https://your-app.com                 [Check my app →] ]│
└────────────────────────────────────────────────────────────┘
```
- `rounded-3xl border bg-card px-6 py-16 md:py-24 text-center relative overflow-hidden`, com o brilho verde no topo.
- H2 (mesmo estilo de seção, centralizado): "Let Dino break it before your users do."
- Reuse o `HeroUrlForm` (mesmo comportamento). No beta fechado, o `WaitlistForm` na variante `pill` (ver o herói).

---

## 11. Rodapé

- `border-t mt-24 py-10`. Container em `flex flex-col gap-6 md:flex-row md:items-center md:justify-between`.
- Esquerda: `Wordmark size="sm"` + `text-sm text-muted-foreground`: "QA for apps built with AI."
- Direita: links `text-sm text-muted-foreground hover:text-foreground`: "How it works", "FAQ", "Log in". "Privacy" e "Terms" entram quando as páginas existirem.
- Linha final: `mt-8 text-xs text-muted-foreground`: "© 2026 Dino. Made with a magnifying glass."

---

## 12. SEO e performance

- `metadata` da página: título "Dino · Let Dino break your app before your users do", descrição = subtítulo do herói.
- Open Graph: imagem 1200×630 pronta em [`mascote/og/og-1200x630.png`](../mascote/og/og-1200x630.png) (fonte editável: `mascote/og/og.html`). Ligar como `app/(marketing)/opengraph-image.png` e `twitter-image.png` (convenção de arquivos do Next), com `twitter.card = "summary_large_image"`.
  - Alt (`opengraph-image.alt.txt` e `twitter-image.alt.txt`): "Dino, a green dinosaur mascot holding a magnifying glass, next to the headline: You built it with AI. Let Dino break it first."
  - A imagem não leva URL nem preço. Se a headline mudar, refaça pelo `og.html`.
  - Versões em pt-BR e es: `og-1200x630-pt.png` e `og-1200x630-es.png`, geradas pelo mesmo `og.html?lang=pt|es`. Os textos e o alt estão em [textos/i18n/landing.md](../textos/i18n/landing.md) §1.
- O herói é estático (Server Component); só o `HeroUrlForm`, o menu mobile e as animações são client.
- O `DinoMascot` do relatório de exemplo usa `priority`; os demais, lazy.
- Meta: LCP < 2,5 s no mobile, CLS < 0,05 (reserve a altura de todas as imagens).

---

## 13. Aceite visual

- [ ] A página é escura mesmo com o sistema em tema claro.
- [ ] 375 px: sem rolagem horizontal; H1 em 3–4 linhas; botão "Check my app" em largura total abaixo do campo.
- [ ] 1440 px: H1 em 2 linhas, ícone do Dino dentro da linha 2, alinhado à altura das letras.
- [ ] Digitar `myapp.com` e enviar leva a `/projects/new?url=https%3A%2F%2Fmyapp.com` (ou ao login, com `next`).
- [ ] Todo mock de relatório mostra "Example"; nenhum número de uso real inventado.
- [ ] Com `prefers-reduced-motion`: sem digitação, sem achados entrando, sem Dino balançando.
- [ ] Teclado: nav → campo → botão → links do FAQ; o `Sheet` mobile prende o foco e fecha com Esc.
- [ ] Preços não aparecem.
