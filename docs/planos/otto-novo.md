# Otto novo: visual, ícones, landing, cadastro e primeiros passos

Pedido do dono (2026-12-22): melhorar funções e design com um ar mais Apple; revisar as imagens (algumas feias, com fundo); trocar os ícones por uma biblioteca menos comum; garantir que qualquer pessoa crie a conta, com e-mail pelo Resend; melhorar a landing usando openbot.run como base; criar um onboarding curto que ajude.

Branch de integração: `feat/otto-novo`. Cada um trabalha em branch e worktree próprios, saindo dela, e entrega ao Fernando, que junta. Um único PR no fim, aprovado pelo dono. Ninguém faz push, deploy nem mexe na produção.

## Decisões

**Visual.** "Estilo Apple" aqui é tipografia, espaço, hierarquia e calma. Vidro líquido já foi testado e o dono achou horrível: nada de vidro, brilho de borda ou reflexo. A base continua shadcn/ui. Superfícies neutras e planas, uma cor de destaque (roxo do Otto), menos bordas, sombra só no que flutua, animação curta (150 a 250 ms) que respeita `prefers-reduced-motion`. Claro e escuro valem igual.

**Ícones.** Solar Icons (`@solar-icons/react`, 480 Design). Cerca de 130 mil downloads por semana contra 150 milhões da lucide. Estilo Linear nos controles; Bold Duotone no item ativo do menu, em estados vazios e na landing (lembra os símbolos da Apple). Desenhos sob CC BY 4.0: crédito obrigatório no README e no rodapé do site. Tudo passa por um arquivo só, `components/icons.tsx`. Logos das redes seguem em `platform-icon.tsx`.

**Imagens.** Os PNG do Otto têm contorno branco serrilhado e restos de sombra cinza no fundo escuro, e a joaninha tem uma mancha branca. Corrigir a partir dos arquivos que já temos, sem gerar imagem paga.

**Conectar ao Claude para qualquer pessoa.** Hoje a página mostra caminhos de pasta do computador do dono: outra pessoa cria a conta mas não consegue conectar. O Otto passa a aceitar a conexão pelo endereço do site (`/api/mcp`, MCP Streamable HTTP, token pessoal no cabeçalho), sem baixar nada. O conector local continua, para subir imagens do computador.

**E-mail.** Supabase Auth envia pelo SMTP do Resend. Tudo fica pronto e só falta domínio e chave do dono. Confirmação de e-mail continua desligada até isso funcionar.

**Onboarding.** Uma tela, no máximo 2 passos, sempre com "Pular": (1) em quais redes você posta; (2) como quer começar: com 3 cartões de exemplo, conectando o Claude ou do zero. Depois, uma lista "Primeiros passos" na tela Hoje com 3 itens que se marcam sozinhos (criar cartão, dar uma data, conectar o Claude) e some ao terminar ou dispensar. Estado em `user_metadata` do Auth, sem migração. Quem já tem cartões não vê o onboarding.

**Funções novas no app.**
- Busca rápida com ⌘K / Ctrl K (achar cartão, criar, ir para uma tela, trocar tema).
- Remarcar atrasados na tela Hoje: por cartão (hoje, amanhã, escolher data) e "Trazer todos para hoje", com desfazer.

## Etapas e donos

| Etapa | Quem | Branch | Arquivos |
|---|---|---|---|
| 1a. Guia visual, textos e imagens | Marina | `design/otto-novo` | `docs/design/otto-novo.md`, `public/brand`, `src/app/*icon.png`, `public/og` |
| 1b. Ícones | Pedro | `feat/icones-solar` | `components/icons.tsx` e os imports |
| 1c. Conexão remota e e-mail | Júlia | `feat/mcp-remoto-email` | `app/api/mcp`, `lib/mcp`, página Conectar, `supabase/templates`, `scripts` |
| 1d. Onboarding | Caio | `feat/onboarding` | `components/onboarding`, `lib/onboarding` |
| 2a. Visual do app, ⌘K e atrasados | Pedro | `feat/app-visual` | `components/studio`, `components/ui`, `globals.css` |
| 2b. Landing | Caio | `feat/landing-nova` | `components/marketing`, `(marketing)` |
| 3. Revisão técnica e de segurança | Helena | | conexão remota primeiro |

## Pronto quando

`pnpm typecheck`, `lint`, `test` e `build` passam; en, es e pt-BR completos; claro e escuro; celular de 375 px sem rolagem lateral; teclado e foco visível. Dados de teste só com `@example.test`. Commits terminam com `Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>`.
