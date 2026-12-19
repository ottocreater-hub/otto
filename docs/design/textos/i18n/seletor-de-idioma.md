# Seletor de idioma (visual)

**Status:** proposta da Marina (15/12/2026). Implementa a regra do Fernando: "sempre um seletor de idioma visível, nunca prender alguém num idioma". A rota (prefixo ou cookie) e a detecção ficam no plano da Helena. Esta página só define a aparência e o lugar do seletor.

## 1. Regras

- **Três opções, cada uma no próprio idioma:** English · Español · Português. Nunca bandeiras, porque país não é idioma (um brasileiro em Portugal, um mexicano nos EUA).
- **Código curto** no botão fechado: `EN`, `ES`, `PT`. Use `PT`, nunca `BR`.
- A escolha manual **ganha de tudo**: do país e do navegador. Ela fica salva (plano da Helena).
- **Trocar de idioma não leva a pessoa para outra página.** Ela continua na mesma tela, na mesma âncora, e o que já foi digitado não se perde. Se isso não der em alguma tela, o seletor só aparece fora de formulários longos.
- `aria-label`: "Language" / "Idioma" / "Idioma". Cada opção leva `lang` ("en", "es", "pt-BR"), para o leitor de tela pronunciar certo.

## 2. Onde fica

| Lugar | Como |
|---|---|
| Nav da landing, desktop | À esquerda de "Log in": `Button variant="ghost" size="sm" className="rounded-full gap-1.5 text-muted-foreground"` com ícone `languages` (lucide) `size-4` + código (`EN`). Abre `DropdownMenu` (`align="end"`) com as 3 opções e `check` na atual. |
| Menu mobile (Sheet) | Abaixo dos links e acima do botão, uma linha "Language" (no idioma atual) com `ToggleGroup` de 3 itens (`EN` `ES` `PT`), `variant="outline"`, largura total. |
| Rodapé da landing e do `/waitlist` | À direita dos links: o mesmo `DropdownMenu`, mas o botão mostra o nome inteiro ("English ▾"), `variant="ghost" size="sm"`. |
| Telas de auth (`/login`, `/signup`, `/auth/*`) | Abaixo do card, centralizado, o mesmo botão do rodapé. |
| App logado | Menu do usuário → item "Language" com submenu das 3 opções. Em Configurações, um campo "Language" com `Select`. |

```
Nav desktop:   [◉ dino]   How it works  Checks  FAQ    [🌐 EN ▾] [Log in] [Sign up]
                                                          └─ ✓ English
                                                               Español
                                                               Português

Menu mobile:   How it works
               Checks
               FAQ
               ───────────────────────────
               Language   [ EN | ES | PT ]
               [        Sign up         ]
```

## 3. Aviso de detecção

Não tem banner ou pop-up "We detected you're in Brazil". A página já abre no idioma detectado, e o seletor fica sempre à vista. Um aviso a mais só atrapalha.

## 4. Textos do seletor

| Chave | en | pt-BR | es |
|---|---|---|---|
| `lang.label` | Language | Idioma | Idioma |
| `lang.en` | English | English | English |
| `lang.es` | Español | Español | Español |
| `lang.pt` | Português | Português | Português |

Os nomes das opções **não** se traduzem: cada um aparece sempre no próprio idioma.
