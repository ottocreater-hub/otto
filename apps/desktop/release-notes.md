<!-- Texto do rascunho de release. Atualize a lista "ainda não testado" a cada versão. -->

App do Otto para Mac e Windows. Ele abre o Otto em uma janela própria: a conta é a mesma do site.

## Como o app funciona

- **Janela.** No Mac, sem a barra de título: os três botões ficam sobre a página. No Windows, a barra comum do sistema, com o menu.
- **Atalhos.** Criar cartão: ⌘N. Hoje, Quadro e Calendário: ⌘1, ⌘2 e ⌘3. Buscar: ⌘K. No Windows, use Ctrl no lugar de ⌘.
- **Idioma.** Na primeira vez, o app abre no idioma do computador (português, espanhol ou inglês). Se você trocar o idioma no Otto, o app acompanha.
- **Abertura.** O app anota no seu computador apenas se havia uma conta aberta (sim ou não), para desenhar a tela de abertura. Não anota qual conta.

## Arquivos

- `Otto-mac-arm64.dmg`: Mac com chip Apple
- `Otto-mac-x64.dmg`: Mac com processador Intel
- `Otto-windows-x64.exe`: Windows 10 ou 11 de 64 bits
- `SHA256SUMS`: para conferir o download

## Avisos

- **Sem atualização automática.** Quando sair versão nova, o app avisa e abre o download.
- **Sem assinatura, o sistema avisa na primeira vez.** No Mac: tente abrir, depois Ajustes do Sistema > Privacidade e Segurança > Abrir Mesmo Assim. No Windows: Mais informações > Executar assim mesmo.

## Ainda não testado

- Windows em um computador de verdade, inclusive a janela, o menu e os atalhos (o teste automático só instala, abre e fecha).
- Mac com processador Intel.
- Assinatura da Apple e da Microsoft e a notarização.
- O aviso de versão nova.
- Baixar anexos do armazenamento de produção.
