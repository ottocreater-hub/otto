<!-- Texto do rascunho de release. Atualize a lista "ainda não testado" a cada versão. -->

App do Otto para Mac e Windows. Ele abre o Otto em uma janela própria: a conta é a mesma do site.

## O que muda na 0.4.0

- **Aviso de versão nova.** Sai a caixa do sistema. Das próximas vezes, o aviso aparece dentro do Otto, depois de entrar na conta.
- **Idioma.** O menu e as telas do app voltam a acompanhar o idioma escolhido no Otto.
- **Ícone novo.**

Antes de instalar por cima da versão anterior, salve o que estiver escrevendo e feche o Otto. No Mac, arraste para Aplicativos e substitua.

## Como o app funciona

- **Janela.** No Mac, sem a barra de título: os três botões ficam sobre a página. No Windows, a barra comum do sistema, com o menu.
- **Mudanças não salvas.** Ao fechar, sair ou recarregar com texto não salvo, o app pergunta antes se você quer mesmo sair.
- **Atalhos.** Criar cartão: ⌘N. Hoje, Quadro e Calendário: ⌘1, ⌘2 e ⌘3. Buscar: ⌘K. No Windows, use Ctrl no lugar de ⌘.
- **Idioma.** Na primeira vez, o app abre no idioma do computador (português, espanhol ou inglês). Se você trocar o idioma no Otto, o app acompanha.
- **Abertura.** O app anota no seu computador apenas se havia uma conta aberta (sim ou não), para desenhar a tela de abertura. Não anota qual conta.
- **Lembrete e modo gravação.** O app deixa o Otto mostrar o aviso do computador e manter a tela ligada. O aviso só aparece com o app aberto (a janela pode estar minimizada). No Mac, com a janela fechada não há aviso. Se não aparecer, veja os ajustes de notificações do computador.

<!-- A linha do lembrete acima só vale se o lembrete e o modo gravação já estiverem no site. -->

## Arquivos

- `Otto-mac-arm64.dmg`: Mac com chip Apple
- `Otto-mac-x64.dmg`: Mac com processador Intel
- `Otto-windows-x64.exe`: Windows 10 ou 11 de 64 bits
- `SHA256SUMS`: para conferir o download

## Avisos

- **Sem atualização automática.** Quando sair versão nova, o Otto avisa na tela, com o botão de baixar. Quem instala é você.
- **Sem assinatura, o sistema avisa na primeira vez.** No Mac: tente abrir, depois Ajustes do Sistema > Privacidade e Segurança > Abrir Mesmo Assim. No Windows: Mais informações > Executar assim mesmo.

## Ainda não testado

- Windows em um computador de verdade, inclusive a janela, o menu e os atalhos (o teste automático só instala, abre, fecha e instala por cima da versão publicada).
- Mac com processador Intel.
- Assinatura da Apple e da Microsoft e a notarização.
- O aviso de versão nova numa atualização de verdade (só dá para ver quando sair a versão depois desta).
- Instalar por cima no Windows com a janela do instalador na tela (o teste automático instala em silêncio).
- O aviso do computador no Windows. No Mac, foi testado só com um app de teste, sem atualizar por cima de outra versão.
- Baixar anexos do armazenamento de produção.
- A pergunta de mudanças não salvas no Windows e quando o computador é desligado.
