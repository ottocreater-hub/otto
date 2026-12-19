# i18n: glossário e guia de tom (en · es · pt-BR)

**Status:** proposta da Marina (15/12/2026), para o Pedro executar junto com o plano de i18n da Helena.
**Pedido:** o dono quer o site em inglês, espanhol e português, escolhido pelo país (decisão de 15/12). Ver o pedido do Fernando e o plano técnico da Helena ([docs/planos/i18n.md](../../../planos/i18n.md)).
**Arquivos desta pasta:**

| Arquivo | O que tem |
|---|---|
| `glossario-e-tom.md` (este) | regras de tom, glossário, comprimento, formatos |
| [landing.md](landing.md) | todos os textos da landing nos 3 idiomas, com metadados e imagem de compartilhamento |
| [beta-e-lista.md](beta-e-lista.md) | recusa do cadastro, lista de espera e e-mail de aprovação |
| [autorizacao.md](autorizacao.md) | texto de autorização v1 nos 3 idiomas, com a proposta jurídica (**pendência para o advogado**) |
| [erros-de-scan.md](erros-de-scan.md) | mapa `SCAN_ERROR_MESSAGES`, o novo texto de `worker_lost` e a frase de apoio de cada código (**pendência para a Júlia**) |
| [seletor-de-idioma.md](seletor-de-idioma.md) | visual do seletor de idioma |

O inglês continua sendo o **texto de origem**: os textos em inglês dos outros documentos (`textos/*.md`, `telas/*.md`) seguem valendo. Esta pasta só acrescenta es e pt-BR. Quando um texto em inglês mudar, os três mudam juntos.

---

## 1. Regras que valem nos 3 idiomas

1. **Não se traduzem:**
   - os nomes do produto e do mascote: **Dino**, a marca `dino`;
   - os nomes de terceiros: Lovable, Bolt, Replit, Cursor, Claude Code, Chrome, Supabase;
   - URLs, caminhos (`/signup`), códigos (`500`, `POST`), IDs e e-mails de exemplo (`@example.com`, que é um domínio reservado; **nunca** `@exemplo.com`).
2. **O Dino é "ele".** Em pt-BR, o nome leva artigo: "**o** Dino encontra…", "deixe **o** Dino…". Em es, o nome vai sem artigo: "Dino encuentra…".
3. **A mesma honestidade.** Nenhuma tradução pode prometer mais que o inglês. Atenção a "garantia", "seguro", "certificado", "aprovado" e "pronto para produção".
4. **Fiel, não literal.** Traduza o sentido, no tom do Dino. Expressões que só fazem sentido em inglês mudam. Por exemplo, "in plain English" vira "em linguagem simples" / "en palabras simples", **nunca** "em inglês".
5. **A frase do mascaramento é fiel palavra por palavra:** fala de **campos** de senha, e-mail e cartão, não de "senhas e e-mails" em geral. Um e-mail escrito como texto na página **não** é mascarado. Ver o glossário, linha "masked fields".
6. **Sem bandeiras** para idioma (país ≠ idioma). Use o nome do idioma na própria língua: English, Español, Português.
7. **`<html lang>`:** `en`, `es`, `pt-BR`.

## 2. Tom por idioma

### pt-BR
- **Você**, nunca "tu" nem "o senhor". "Te" como objeto é aceito em frases curtas ("vamos te avisar"), porque é o natural no Brasil. Não misture com "lhe".
- Frases curtas e diretas, como no inglês. Prefira o verbo ao substantivo: "Cole a URL", não "Realize a inserção da URL".
- **Botões no infinitivo** ("Criar conta", "Copiar prompt", "Tentar de novo"). **Instruções no imperativo** ("Cole a URL do seu app").
- Anglicismos aceitos por serem do dia a dia de quem faz app com IA: **app, bug, prompt, link, beta, URL, QA, login** (substantivo). **Não use:** "printar", "dar um scan", "deployar".
- "Bug" é masculino: o bug, os bugs. "App" é masculino: o app.

### es (neutro, para América Latina e Espanha)
- **Tú**, nunca "usted" nem "vos". Plural "ustedes" (nunca "vosotros").
- Evite regionalismos: use "computadora/ordenador" só se não houver saída; "celular/móvil" → **"teléfono"**; "plaza/cupo" → **"lugar"**; "añadir/agregar" → **"agregar"** (entendido nos dois lados).
- **Botões no infinitivo** ("Crear cuenta", "Copiar prompt"), como nos produtos em espanhol mais comuns. **Instruções no imperativo de tú** ("Pega la URL de tu app").
- Abra a pergunta e a exclamação: **¿ … ?** e **¡ … !**
- Anglicismos aceitos: **app, bug, prompt, beta, URL, QA, login** (substantivo). "App" é **feminino**: la app, apps creadas. "Bug" é masculino: el bug.
- "Prueba" quer dizer *teste*. Para *evidência*, use **"evidencia"**, nunca "prueba", para não confundir.

## 3. Glossário

| Conceito (en) | pt-BR | es | Nota |
|---|---|---|---|
| Dino | Dino (o Dino) | Dino | não traduzir |
| app | app (o app) | app (la app) | |
| bug | bug (o bug) | bug (el bug) | |
| scan (o objeto: "Run scan", histórico) | análise | análisis | "Run scan" → "Rodar análise" / "Ejecutar análisis" |
| test (o ato: "Dino tested") | teste / testar | prueba / probar | |
| check (cada verificação) | verificação | comprobación | "38 checks" → "38 verificações" / "38 comprobaciones" |
| report | relatório | informe | |
| finding / issue | problema | problema | na UI em inglês é "issue"; "finding" é só interno |
| evidence / proof | evidência / provas | evidencia | es: nunca "prueba" |
| screenshot | captura de tela | captura de pantalla | |
| fix prompt | prompt de correção | prompt de corrección | |
| steps to reproduce | passos para reproduzir | pasos para reproducirlo | |
| severity | gravidade | gravedad | |
| Critical / High / Medium / Low / Info | Crítico / Alto / Médio / Baixo / Info | Crítico / Alto / Medio / Bajo / Info | |
| Passed / Failed / Not run / Couldn't check | Passou / Falhou / Não rodou / Não deu para verificar | Aprobado / Falló / No se ejecutó / No se pudo comprobar | |
| Couldn't test | Não deu para testar | No se pudo probar | status roxo |
| Observed | Observado | Observado | origem do problema |
| AI suggestion | Sugestão da IA | Sugerencia de la IA | |
| Navigation / Sign up & login / Forms / Mobile layout / Usability / Errors & network | Navegação / Cadastro e login / Formulários / Layout no celular / Usabilidade / Erros e rede | Navegación / Registro e inicio de sesión / Formularios / Diseño en el teléfono / Usabilidad / Errores y red | categorias |
| masked fields ("password, email and card fields masked") | campos de senha, e-mail e cartão mascarados | campos de contraseña, correo electrónico y tarjeta enmascarados | **fiel**: são os *campos*. "enmascarados" é o termo técnico (enmascaramiento de datos). Não use "ocultos", que sugere a imagem toda escondida |
| private beta | beta fechado (o beta) | beta privada (la beta) | |
| waitlist | lista de espera | lista de espera | |
| spot (na lista) | vaga | lugar | |
| invite | convite | invitación | |
| Log in | Entrar | Iniciar sesión | |
| Sign up (botão) | Criar conta | Crear cuenta | |
| sign-up (o cadastro) | cadastro | registro | |
| Log out | Sair | Cerrar sesión | |
| dashboard | painel | panel | |
| project | projeto | proyecto | |
| settings | configurações | configuración | |
| email (campo) | E-mail | Correo electrónico | no texto corrido es: "correo" |
| password | senha | contraseña | |
| Try again | Tentar de novo | Intentar de nuevo | |
| Learn more | Saiba mais | Más información | |
| permission (to test) | permissão | permiso | |
| security audit | auditoria de segurança | auditoría de seguridad | |
| penetration testing | teste de invasão (pentest) | pruebas de penetración (pentesting) | |
| fake data | dados falsos | datos falsos | |
| staging / test version | versão de teste | versión de prueba | |
| "on our side" | do nosso lado | por nuestra parte | |

## 4. Comprimento e layout (Pedro)

- pt-BR e es ficam, em média, **20 a 35% mais longos** que o inglês. Os pontos que mais sofrem:
  - **H1 do herói** a 88 px. A regra "2 linhas em 1440" vale só para o inglês. Em es e pt-BR, até 3 linhas são aceitas. Se passar de 3, reduza para `lg:text-[76px] lg:leading-[78px]` só nesses idiomas.
  - **Botão da pílula** "Entrar na lista de espera" / "Únete a la lista de espera": cabe no desktop. Abaixo de `sm` ele já vai para a linha de baixo.
  - **Nav:** "Comprobaciones" é o item mais longo. Confira 768 px (`md`).
  - **Contadores do relatório** e **badges** de gravidade e de status: confira que não quebram linha em 375 px.
- **Não monte frase por concatenação.** Use mensagens com variáveis (`{count}`, `{app}`) e partes ricas (`<link>…</link>`, `<dino>…</dino>`), porque a ordem das palavras muda.
- **Plural** pelo formatador (`Intl.PluralRules` ou o da biblioteca): "1 problema / 2 problemas" (pt e es), "1 verificação pulada / 3 verificações puladas".
- **Números, datas e duração** pelo `Intl` com o idioma da página: "2m 14s" vira "2 min 14 s" em pt e es.
- **Listas** ("A, B ou C") por `Intl.ListFormat` com `type: "disjunction"` quando for uma lista de verdade.
- **Aspas:** en “…”, pt “…”, es «…» ou “…”. Use “…” nos três, para simplificar.

## 5. O que fica em inglês por ora

- Os e-mails do Supabase Auth (confirmação, redefinição de senha), como decidido pelo Fernando.
- O conteúdo que a IA gera nos relatórios (título do problema, passos, prompt de correção): **decisão em aberto para a Helena/Fernando.** Hoje ele sai em inglês. Se o relatório ficar em pt e o problema em inglês, a tela mistura idiomas. Duas saídas:
  - (a) gerar no idioma da pessoa;
  - (b) manter em inglês e mostrar um aviso curto.

  Recomendo (a) para os textos lidos pela pessoa. O prompt de correção pode ficar em inglês, porque as ferramentas de IA o entendem melhor; aí o rótulo diz "Prompt de correção (em inglês)".

  **Decisão da Helena (15/12):** (a), e **tudo** no idioma do scan (`scans.locale`, plano de i18n §3.7), inclusive o prompt de correção. Uma tela fica num idioma só, e as ferramentas de IA (Lovable, Bolt, Cursor, Claude Code) aceitam prompt em pt e es. O rótulo fica "Prompt de correção", sem "(em inglês)". Se o beta mostrar correções piores fora do inglês, revemos.
- O e-mail de aprovação do beta tem versão nos 3 idiomas em [beta-e-lista.md](beta-e-lista.md) §3. É simples: o dono copia e cola o modelo certo.
