# App do Otto para Mac e Windows

O app é uma janela própria que abre `https://useotto.vercel.app`. Ele não tem cópia do site nem banco: a conta e os cartões são os mesmos do navegador. Código em `apps/desktop` (Electron 45 e electron-builder 26).

`apps/desktop` fica **fora do workspace da raiz** (tem o próprio `pnpm-workspace.yaml` e lockfile). Assim `pnpm install`, `lint`, `typecheck` e `test` da raiz não mudam, e a Vercel não baixa o Electron (a pasta também está no `.vercelignore`).

## Montar e testar

Na raiz do repositório:

```sh
pnpm desktop:install   # instala só as dependências do app
pnpm desktop:check     # lint, tipos e testes
pnpm --dir apps/desktop check:unload   # saída com texto não salvo, no Electron de verdade (abre janelas)
pnpm --dir apps/desktop dist:mac --arm64   # .dmg em apps/desktop/dist/release
pnpm --dir apps/desktop dist:win --x64     # .exe (rode no Windows)
```

Para apontar o app montado para o site do seu computador:

```sh
OTTO_APP_URL=http://localhost:3000 apps/desktop/dist/release/mac-arm64/Otto.app/Contents/MacOS/Otto --user-data-dir=/tmp/otto-teste
```

`OTTO_APP_URL` só aceita endereço local (`localhost`, `127.0.0.1`, `[::1]`); qualquer outro é ignorado. `--user-data-dir` evita misturar o teste com a sua conta.

Teste automático que controla o app pela porta de depuração precisa usar a versão **não empacotada**, porque o app montado descarta a opção:

```sh
cd apps/desktop && pnpm build
OTTO_APP_URL=http://localhost:3000 pnpm exec electron . --remote-debugging-port=9222 --user-data-dir=/tmp/otto-teste
```

## Entrar pelo navegador

O botão só aparece no site quando o user agent tem `OttoDesktop/<versão>`. O app intercepta a navegação para `/desktop/login` e abre o navegador padrão. O endereço aberto é montado no processo principal com o site fixo do app: nada vindo da página define o destino.

1. O app abre `<site>/desktop/authorize?state=…&code_challenge=…` e mostra "Continue no navegador que abriu", com "Abrir de novo" e "Cancelar".
2. O site responde com `otto://auth/callback?code=…&state=…`.
3. O app troca o código em `POST <site>/desktop/exchange` (cabeçalho `x-otto-desktop: 1`, corpo `code` e `code_verifier`), com a sessão da janela. Depois apaga os dados da conta anterior, recarrega e mostra com qual conta entrou.

`state` e `code_verifier` ficam só na memória do processo principal, valem uma vez e por 10 minutos; um pedido novo substitui o anterior. Nada disso vai para log.

Um link no formato certo com um `state` que esta cópia nunca pediu (outra cópia do Otto, app fechado e reaberto pelo link, ou link forjado) não usa o código e mostra: "Este login foi pedido em outra janela do Otto. Tente entrar de novo por aqui." O link repetido, cancelado, substituído ou vencido de um pedido desta cópia é ignorado sem aviso.

**O certo é ter uma cópia só do Otto, em Aplicativos.** O sistema entrega o `otto://` a uma delas, que pode não ser a que pediu.

**Registro do `otto://`:** no Mac vem do `Info.plist` (`protocols` do electron-builder). No Windows o `protocols` **não vale para o instalador NSIS**; o app montado se registra ao abrir (`app.setAsDefaultProtocolClient`), e a desinstalação deixa a chave `HKCU\Software\Classes\otto` para trás.

**Ao testar no Mac:** qualquer `Otto.app` montado que exista no disco pode ser registrado pelo sistema. Com mais de uma cópia com o mesmo identificador (`app.useotto.desktop`), o link pode abrir outra em vez da que está aberta. No fim do teste, tire o registro de cada cópia:

```sh
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u /caminho/do/Otto.app
```

## Janela e menu

No Mac a janela não tem barra de título: os três botões ficam sobre o topo da página. No Windows continua a barra comum do sistema, com o menu, até haver um Windows de verdade para testar.

O menu pede à página cinco coisas (⌘ no Mac, Ctrl no Windows):

| Comando    | Atalho    | Evento          |
| ---------- | --------- | --------------- |
| Novo cartão | ⌘/Ctrl+N | `otto:new-card` |
| Hoje       | ⌘/Ctrl+1  | `otto:today`    |
| Quadro     | ⌘/Ctrl+2  | `otto:board`    |
| Calendário | ⌘/Ctrl+3  | `otto:calendar` |
| Buscar     | ⌘/Ctrl+K  | `otto:search`   |

Cada um é um evento sem dados e sem resposta, disparado num mundo isolado. Os itens só ficam ativos em `/today`, `/board`, `/calendar`, `/cards`, `/connect`, `/series` e `/numbers`. O comando é descartado com a página carregando ou com um diálogo do app aberto, e a página o ignora com um diálogo dela na tela (`apps/studio/src/lib/desktop/commands.ts`).

## Sair com texto não salvo

Quando a página segura a saída (`beforeunload`), o Electron cancela calado: fechar, sair, recarregar e trocar de página não fazem nada. Por isso o app trata `will-prevent-unload` e pergunta com um diálogo nativo preso à janela. "Sair" conclui o que a pessoa pediu; "Ficar no Otto" deixa tudo como está.

- Esc fica. No Mac, o Enter não faz nada nesse diálogo (limitação do Electron quando o botão padrão é o mesmo do Esc), então também não sai.
- Nos links que o próprio app desvia (entrar pelo navegador, voltar para a tela inicial), a pergunta aparece uma vez só.
- Na volta do login pelo navegador, quem escolhe ficar não troca de conta: basta entrar de novo.

## Idioma

O app usa o idioma do site, guardado no cookie `otto_locale` (`pt-BR`, `es` ou `en`), o único que ele lê, sempre pelo nome. Se o cookie não existe na abertura, o app grava o idioma do computador; um valor que já existe não é sobrescrito. A cada página carregada ele relê o cookie, e o menu e as telas do app acompanham a troca feita no site.

## Versão nova

Desde a 0.4.0 o app não consulta o GitHub nem mostra caixa: quem avisa é o site, com um card na tela, depois de entrar na conta. O app só se anuncia no user agent:

- `OttoDesktop/<versão>`
- `OttoArch/arm64` ou `OttoArch/x64`, porque todo Mac se diz "Intel" no user agent. O app Intel rodando traduzido num chip ARM (`app.runningUnderARM64Translation`) anuncia `arm64`. Isso vale também no Windows em ARM, para o qual não há arquivo próprio.

O user agent é só aparência (qualquer navegador pode imitar) e nunca libera dado nem ação. O botão de baixar é um link comum em janela nova: o app o abre no navegador do computador. O site não escolhe nada que o app baixe ou execute, e não há ponte entre os dois.

- **Quem usa a 0.3.0 ou anterior** continua vendo a caixa do sistema, que o site não consegue desligar.
- **Ordem:** o site com o aviso vai ao ar **antes** da versão do app. Ao contrário, quem instalasse ficaria sem aviso nenhum.
- **Voltar atrás:** marcar a versão anterior como **latest** no GitHub. Quem já instalou não volta sozinho.

## Arquivo de sim ou não

`signed-in.json`, na pasta de dados do app, guarda só `true` ou `false`: havia uma conta aberta na última tela vista. Vira `true` em `/today`, `/board`, `/calendar`, `/cards`, `/connect`, `/series`, `/numbers` e `/welcome`, e `false` em `/login`, `/signup` e `/forgot-password`. Serve apenas para escolher o desenho das telas "abrindo" e "sem internet" do próprio app, com ou sem barra lateral. Não diz nada sobre a conta.

## Tema da janela

A janela segue o tema escolhido **no site** (claro, escuro ou sistema), inclusive com o app aberto; o último visto vale para a abertura e a tela sem internet. O app lê a chave `theme` do `localStorage` num mundo isolado, sem ponte para a página. Sem escolha guardada, fica claro, que é o padrão do site novo (`apps/studio`); se o padrão do site mudar, `apps/desktop/src/theme.ts` muda junto. Entrar pelo navegador apaga os dados locais, então o tema volta ao claro.

## Aviso do sistema

O aviso é o do navegador (`new Notification`), sem canal novo entre a página e o app. Precisa do app 0.3.0 e da janela aberta (pode estar minimizada). No Mac, fechar a janela deixa o app vivo, mas sem página, e não avisa.

**`Notification.permission` no app não é a escolha do sistema.** Ele responde `granted` para o Otto mesmo antes de o sistema perguntar, e `onshow` dispara sem o aviso ter aparecido. A página não tem como saber se a pessoa negou o aviso nos ajustes do computador; o aviso dentro do Otto precisa continuar existindo.

**Medido no Mac** (27/12/2026, macOS 27.0.1, chip Apple, Electron 45.8.2, app de teste com assinatura ad hoc aberto de uma pasta): o sistema pede permissão, o aviso aparece com a janela minimizada, o clique (`onclick` com `window.focus()`) traz a janela e continua valendo ao reabrir o app. O pedido do sistema é um aviso no canto da tela, fácil de perder. Não medido: recusa, atualização por cima com um build novo e app em `/Applications`.

No Windows o app usa o nome `app.useotto.desktop` (o `appId`), que liga o aviso ao atalho criado pelo instalador. Ainda não testado em um Windows de verdade.

## Publicar uma versão

1. Suba a versão em `apps/desktop/package.json` e atualize `apps/desktop/release-notes.md` (principalmente o que não foi testado). Passe pelo PR normal até a `main`.
2. Crie a tag `app-vX.Y.Z` (igual à versão do `package.json`) no commit da `main`. **Só a tag cria versão.** Rodar o workflow `release-desktop` manualmente na `main` é um ensaio: monta Mac e Windows e guarda os arquivos por 7 dias na própria execução, sem criar release.
3. A esteira confere tag, versão e se o commit está na `main`, monta Mac e Windows, instala e abre no Windows, instala por cima da versão publicada, gera `SHA256SUMS`, atesta a origem dos arquivos e cria um **rascunho** (atestado e rascunho só na rodada por tag).
4. Quem tira do rascunho é o Fernando, depois da aprovação da Helena e da Beatriz, e com o site que a versão precisa já no ar.

**Instalar por cima** (`apps/desktop/scripts/check-windows-upgrade.cjs`, só na máquina da esteira): baixa o instalador publicado, confere a soma, instala e grava um cookie persistente por uma página local. Depois instala a versão nova por cima, uma vez com o app fechado e outra com ele aberto, e confere a versão, o `OttoArch` e o cookie. O instalador roda com `/S`: o aviso de que o Otto está aberto se responde sozinho e o programa é encerrado pelo sistema, sem a pergunta de texto não salvo. O teste não cobre o que a pessoa vê nessa hora nem os avisos do Windows. Rodada manual feita depois de publicar a própria versão só testa a reinstalação, e avisa.

A página de download usa `https://github.com/ottocreater-hub/otto/releases/latest/download/<arquivo>`, com estes nomes fixos:

- `Otto-mac-arm64.dmg`
- `Otto-mac-x64.dmg`
- `Otto-windows-x64.exe`

Por isso:

- o release do app precisa ser o marcado como **latest**; qualquer outro release do repositório é criado com `--latest=false`;
- o repositório precisa continuar **público** (download sem conta e atestado de origem).

## Chaves que faltam para assinar

Hoje não há nenhuma. Os secrets ficam no Environment **`desktop-release`** do GitHub. Antes da primeira publicação, no GitHub (se o Environment não existir, o GitHub cria um vazio, sem proteção):

- criar o Environment `desktop-release`, limitado à `main` e às tags `app-v*`;
- exigir nele a **aprovação de uma pessoa** (_required reviewers_) antes de cada uso;
- criar uma regra para as tags `app-v*`: **só o dono cria**, ninguém move nem apaga.

| Sistema | Secrets                                                                                                                                                          | O que é preciso ter                        |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Mac     | `CSC_LINK`, `CSC_KEY_PASSWORD`                                                                                                                                    | certificado Developer ID (conta paga Apple) |
| Mac     | `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`                                                                                                        | para a notarização (conferência da Apple)  |
| Windows | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `OTTO_AZURE_ENDPOINT`, `OTTO_AZURE_ACCOUNT`, `OTTO_AZURE_PROFILE`, `OTTO_WINDOWS_PUBLISHER`          | Azure Artifact Signing (serviço pago)      |

Sem eles a montagem funciona do mesmo jeito: o Mac sai com assinatura local ("ad hoc") e o Windows sem assinatura.

## O que a pessoa vê sem assinatura

**Mac:** ao abrir um app baixado, aparece "O Item Otto Não Foi Aberto" (a Apple não pôde verificar), com "Mover para o Lixo" e "OK". Para abrir: clicar em OK, ir em Ajustes do Sistema > Privacidade e Segurança, clicar em **Abrir Mesmo Assim** e digitar a senha do Mac ([guia da Apple](https://support.apple.com/pt-br/guide/mac-help/mh40617/mac)). O botão fica disponível por cerca de uma hora.

**Windows:** o SmartScreen costuma avisar; o caminho é "Mais informações" e "Executar assim mesmo" (ainda não testado com o nosso instalador).

## Segurança

- Janela isolada (`contextIsolation`, `sandbox`, sem Node na página e sem ponte entre o site e o sistema).
- Só o endereço do Otto navega dentro do app; links `https` abrem no navegador; janelas novas são negadas.
- Permissões negadas, menos três, e só para o endereço do Otto: copiar texto (`clipboard-sanitized-write`), aviso do sistema (`notifications`) e manter a tela ligada (`screen-wake-lock`). Vale no pedido da página e na consulta do Chromium. Câmera, microfone, localização, dispositivos e qualquer outra origem seguem negados.
- "Fuses" (chaves de recurso do Electron, gravadas antes de assinar) fechadas: sem rodar como Node, sem `NODE_OPTIONS`, sem inspetor, só carrega o `app.asar` e confere a integridade dele.

Para conferir o app montado:

```sh
codesign --verify --deep --strict --verbose=2 Otto.app
npx @electron/fuses read --app Otto.app
```

### Limites conhecidos da 0.4.0

- **Cookies sem criptografia extra** (`enableCookieEncryption` desligado): a sessão fica na pasta do usuário, protegida só pelas permissões do sistema. Ligar exige assinatura estável.
- **Sem atualização automática.** O site avisa quando há versão nova; baixar e instalar é com a pessoa. Na tela de entrada não há aviso. Correção séria do Electron pede versão nova. O Electron 45 deixa de receber correções em **27/04/2027**.
- **Porta de depuração.** O app montado descarta `--remote-debugging-port` e `--remote-debugging-pipe` na partida, porque a porta abre sem senha e entrega até o cookie da sessão. É reforço, não barreira: quem já consegue iniciar programas na conta da pessoa tem outros caminhos, e as fuses não cobrem essas opções.
- **Pendências:**
  - alerta de segurança no `plist` 3.1.0, dependência de montagem do electron-builder, que não vai dentro do app (corrigido no 5.0.1; `pnpm audit --prod` em `apps/desktop` não acusa nada). `tar`, `minimatch` e `semver` têm versão fixada em `apps/desktop/pnpm-workspace.yaml`;
  - downloads do mesmo site;
  - link `https` aberto no navegador sem clique da pessoa.
- **Endereço fixo:** os apps instalados dependem de `useotto.vercel.app` continuar no ar, **sem redirecionar** para outro domínio. Trocar de domínio exige versão nova antes.
