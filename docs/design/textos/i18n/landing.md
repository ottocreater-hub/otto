# i18n: textos da landing (en · es · pt-BR)

**Status:** proposta da Marina (15/12/2026). A origem é o código da landing na main (`components/marketing/*`, `app/(marketing)/*`) e a spec [02-landing.md](../../telas/02-landing.md). Regras e glossário em [glossario-e-tom.md](glossario-e-tom.md).
**Fora daqui:** o `WaitlistForm` e a página `/waitlist` estão em [beta-e-lista.md](beta-e-lista.md). O pricing está escondido: os textos dele entram quando ele for ao ar.

Notação: `{mark}` é o tile com o `DinoMark` dentro do H1. `<b>…</b>` marca o trecho em destaque.

---

## 1. Metadados e compartilhamento

| Chave | en | pt-BR | es |
|---|---|---|---|
| `meta.title` | Dino · Let Dino break your app before your users do | Dino · Deixe o Dino quebrar seu app antes dos seus usuários | Dino · Deja que Dino rompa tu app antes que tus usuarios |
| `meta.description` | Paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one. | Cole a URL do seu app. O Dino navega como um usuário de verdade e entrega os bugs, as provas e um prompt para corrigir cada um. | Pega la URL de tu app. Dino navega como un usuario real y te entrega los bugs, la evidencia y un prompt para corregir cada uno. |
| imagem OG | `mascote/og/og-1200x630.png` | `mascote/og/og-1200x630-pt.png` | `mascote/og/og-1200x630-es.png` |
| alt da OG | Dino, a green dinosaur mascot holding a magnifying glass, next to the headline: You built it with AI. Let Dino break it first. | Dino, um mascote de dinossauro verde segurando uma lupa, ao lado do título: Você criou com IA. Deixe o Dino quebrar primeiro. | Dino, una mascota de dinosaurio verde con una lupa, junto al titular: Lo creaste con IA. Deja que Dino lo rompa primero. |
| `og:locale` | `en_US` | `pt_BR` | `es_ES` (ver nota) |

- As três imagens já estão prontas, com o mesmo layout e a mesma fonte (`og.html`, com `?lang=`).
- **`og:locale`:** o Open Graph pede país. Para o es neutro, use `es_ES` e liste `es_419`, `en_US` e `pt_BR` em `og:locale:alternate`. Quem decide a rota é o plano da Helena.

## 2. Nav e menu

| Chave | en | pt-BR | es |
|---|---|---|---|
| `nav.howItWorks` | How it works | Como funciona | Cómo funciona |
| `nav.checks` | Checks | Verificações | Comprobaciones |
| `nav.faq` | FAQ | Dúvidas | Preguntas |
| `nav.logIn` | Log in | Entrar | Iniciar sesión |
| `nav.signUp` | Sign up | Criar conta | Crear cuenta |
| `nav.openDashboard` | Open dashboard | Abrir painel | Abrir panel |
| `nav.openMenu` (aria) | Open menu | Abrir menu | Abrir menú |
| `nav.menuTitle` (sr-only) | Menu | Menu | Menú |
| `nav.menuDescription` (sr-only) | Links to the sections of the page and to your account. | Links para as seções da página e para a sua conta. | Enlaces a las secciones de la página y a tu cuenta. |
| `nav.mainLabel` (aria) | Main | Principal | Principal |
| `nav.footerLabel` (aria) | Footer | Rodapé | Pie de página |

## 3. Herói

| Chave | en | pt-BR | es |
|---|---|---|---|
| `hero.chip` | QA for apps built with AI | QA para apps feitos com IA | QA para apps creadas con IA |
| `hero.title1` | You built it with AI. | Você criou com IA. | Lo creaste con IA. |
| `hero.title2` | Let {mark}<b>Dino</b> break it first. | Deixe o {mark}<b>Dino</b> quebrar primeiro. | Deja que {mark}<b>Dino</b> lo rompa primero. |
| `hero.subtitle` | Paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one. | Cole a URL do seu app. O Dino navega como um usuário de verdade e entrega os bugs, as provas e um prompt para corrigir cada um. | Pega la URL de tu app. Dino navega como un usuario real y te entrega los bugs, la evidencia y un prompt para corregir cada uno. |
| `hero.worksWith` | Works with any public URL: {names} or hand-written. | Funciona com qualquer URL pública: {names} ou código feito à mão. | Funciona con cualquier URL pública: {names} o código escrito a mano. |

- `{names}` = "Lovable, Bolt, Replit, Cursor, Claude Code", separados por vírgula nos três idiomas. Só nomes em texto: sem logo, sem "official" e sem "integrates with".
- No H1, o tile fica **sempre colado antes da palavra "Dino"**, em qualquer idioma. Por isso a mensagem tem a parte rica `<dino>`, e o tile não pode ser concatenado.

## 4. Relatório de exemplo (demo)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `demo.label` (aria) | Example report | Relatório de exemplo | Informe de ejemplo |
| `demo.badge` | Example | Exemplo | Ejemplo |
| `demo.title` | Report · {app} | Relatório · {app} | Informe · {app} |
| `demo.completed` | Completed · {duration} | Concluído · {duration} | Completado · {duration} |
| `demo.checks` | {checks} checks · {skipped} skipped | {checks} verificações · {skipped} puladas | {checks} comprobaciones · {skipped} omitidas |
| `demo.count` (aria) | {count} {severity} | {count} {severity} | {count} {severity} |
| `demo.finding1` | Sign up button returns a 500 error | Botão de cadastro retorna erro 500 | El botón de registro devuelve un error 500 |
| `demo.finding2` | Pricing page is wider than a phone | Página de preços mais larga que o celular | La página de precios es más ancha que el teléfono |
| `demo.finding3` | Contact form accepts an empty email | Formulário de contato aceita e-mail vazio | El formulario de contacto acepta un correo vacío |
| `demo.finding4` | “Get started” link goes to a 404 | Link “Começar” leva a um 404 | El enlace “Empezar” lleva a un 404 |
| `prompt.title` | Fix prompt | Prompt de correção | Prompt de corrección |
| `prompt.copy` | Copy prompt | Copiar prompt | Copiar prompt |
| `prompt.copied` | Copied | Copiado | Copiado |

- `{app}` = `acme-notes.app`, `{duration}` = "2m 14s" (en) / "2 min 14 s" (pt, es). Os caminhos (`/signup`, `/pricing` …) não mudam.
- Os badges de gravidade usam o glossário: Crítico/Alto/Médio/Baixo · Crítico/Alto/Medio/Bajo.
- **Prompt do exemplo (`demo.prompt`):**
  - en: On /signup, submitting a valid email and password shows a blank page, and the network log shows POST /api/signup returning 500. Expected: the account is created and the user sees a confirmation message. Reproduce it, find the cause in the code (don't assume), and fix only this issue. Add a test that covers this signup case, and don't change unrelated features.
  - pt-BR: Em /signup, enviar um e-mail e uma senha válidos mostra uma página em branco, e o log de rede mostra POST /api/signup retornando 500. Esperado: a conta é criada e o usuário vê uma mensagem de confirmação. Reproduza o problema, encontre a causa no código (sem supor) e corrija só este problema. Adicione um teste que cubra este caso de cadastro e não mude funcionalidades que não têm relação com ele.
  - es: En /signup, al enviar un correo y una contraseña válidos aparece una página en blanco, y el registro de red muestra POST /api/signup con un 500. Esperado: se crea la cuenta y el usuario ve un mensaje de confirmación. Reprodúcelo, encuentra la causa en el código (sin suponer) y corrige solo este problema. Agrega una prueba que cubra este caso de registro y no cambies funciones que no tengan relación.
- O prompt de correção sai no idioma da página (decisão no glossário §5), então o exemplo usa as três versões acima.

## 5. Como funciona (`#how-it-works`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `how.eyebrow` | How it works | Como funciona | Cómo funciona |
| `how.title` | Three steps. No test plan. | Três passos. Sem plano de testes. | Tres pasos. Sin plan de pruebas. |
| `how.lead` | You don't need to know QA. Dino does the clicking and tells you what it found in plain English. | Você não precisa entender de QA. O Dino faz os cliques e conta o que encontrou em linguagem simples. | No necesitas saber de QA. Dino hace los clics y te cuenta lo que encontró en palabras simples. |
| `how.step1.title` | Paste your URL | Cole sua URL | Pega tu URL |
| `how.step1.text` | Any public address. Confirm it's yours or that you're allowed to test it. | Qualquer endereço público. Confirme que é seu ou que você tem permissão para testar. | Cualquier dirección pública. Confirma que es tuya o que tienes permiso para probarla. |
| `how.step2.title` | Dino clicks around | O Dino sai clicando | Dino hace clic por todo |
| `how.step2.text` | A real browser opens your app, follows links, fills forms with fake data and watches for errors. | Um navegador de verdade abre seu app, segue os links, preenche formulários com dados falsos e fica de olho nos erros. | Un navegador real abre tu app, sigue los enlaces, llena formularios con datos falsos y vigila los errores. |
| `how.step3.title` | Get bugs, proof and fixes | Receba bugs, provas e correções | Recibe bugs, evidencia y correcciones |
| `how.step3.text` | Each issue comes with a screenshot, the steps to reproduce it and a prompt you can paste into your AI tool. | Cada problema vem com uma captura de tela, os passos para reproduzir e um prompt para colar na sua ferramenta de IA. | Cada problema viene con una captura de pantalla, los pasos para reproducirlo y un prompt para pegar en tu herramienta de IA. |

A ilustração do passo 1 mostra `https://your-app.com`. Ela fica igual nos três idiomas, porque é uma URL e não um texto.

## 6. O que o Dino verifica (`#checks`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `checks.eyebrow` | What Dino checks | O que o Dino verifica | Qué comprueba Dino |
| `checks.title` | The stuff that breaks first. | O que quebra primeiro. | Lo primero que se rompe. |
| `checks.lead` | Six kinds of checks, picked for apps that were built fast. | Seis tipos de verificação, escolhidos para apps feitos com pressa. | Seis tipos de comprobaciones, elegidas para apps hechas deprisa. |
| `checks.navigation.title` | Pages and links | Páginas e links | Páginas y enlaces |
| `checks.navigation.text` | Pages that don't load, links that go nowhere, error pages your users would hit. | Páginas que não carregam, links que não levam a lugar nenhum, páginas de erro que seus usuários veriam. | Páginas que no cargan, enlaces que no llevan a ninguna parte, páginas de error con las que se toparían tus usuarios. |
| `checks.auth.title` | Sign up and login | Cadastro e login | Registro e inicio de sesión |
| `checks.auth.text` | Whether the sign up and login forms validate and reach the screen they should. Uses test accounts only, never yours. | Se os formulários de cadastro e login validam os dados e levam à tela certa. Usa só contas de teste, nunca a sua. | Si los formularios de registro e inicio de sesión validan los datos y llevan a la pantalla correcta. Usa solo cuentas de prueba, nunca la tuya. |
| `checks.form.title` | Forms | Formulários | Formularios |
| `checks.form.text` | Required fields, obviously wrong input, and whether you get any feedback after submitting. | Campos obrigatórios, dados claramente errados e se aparece algum retorno depois de enviar. | Campos obligatorios, datos claramente incorrectos y si aparece alguna respuesta después de enviar. |
| `checks.responsive.title` | Mobile layout | Layout no celular | Diseño en el teléfono |
| `checks.responsive.text` | Pages wider than the screen, cut-off content and buttons you can't reach on a phone. | Páginas mais largas que a tela, conteúdo cortado e botões que não dá para alcançar no celular. | Páginas más anchas que la pantalla, contenido cortado y botones que no se alcanzan en el teléfono. |
| `checks.ux.title` | Usability | Usabilidade | Usabilidad |
| `checks.ux.text` | Buttons that do nothing, empty screens and error messages nobody can understand. | Botões que não fazem nada, telas vazias e mensagens de erro que ninguém entende. | Botones que no hacen nada, pantallas vacías y mensajes de error que nadie entiende. |
| `checks.console.title` | Errors and network | Erros e rede | Errores y red |
| `checks.console.text` | JavaScript errors, failed requests and broken resources, captured while Dino browses. | Erros de JavaScript, requisições que falham e recursos quebrados, capturados enquanto o Dino navega. | Errores de JavaScript, solicitudes fallidas y recursos rotos, capturados mientras Dino navega. |
| `checks.note` | Dino never makes real payments, sends real messages or deletes data. | O Dino nunca faz pagamentos reais, não envia mensagens reais nem apaga dados. | Dino nunca hace pagos reales, no envía mensajes reales ni borra datos. |

## 7. Evidência (`#evidence`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `evidence.eyebrow` | Evidence first | Evidência primeiro | Primero, la evidencia |
| `evidence.title` | Proof, not opinions. | Provas, não opiniões. | Evidencia, no opiniones. |
| `evidence.lead` | Every issue shows what Dino saw: the screenshot, the console error, the failed request. Then a fix prompt that sticks to the facts. | Cada problema mostra o que o Dino viu: a captura de tela, o erro do console, a requisição que falhou. Depois, um prompt de correção que fica nos fatos. | Cada problema muestra lo que vio Dino: la captura de pantalla, el error de la consola, la solicitud fallida. Después, un prompt de corrección que se apega a los hechos. |
| `evidence.point1` | Screenshots with password, email and card fields masked | Capturas de tela com campos de senha, e-mail e cartão mascarados | Capturas de pantalla con los campos de contraseña, correo electrónico y tarjeta enmascarados |
| `evidence.point2` | Steps to reproduce, written like a person would | Passos para reproduzir, escritos como uma pessoa escreveria | Pasos para reproducirlo, escritos como lo haría una persona |
| `evidence.point3` | Fix prompts that never guess the root cause | Prompts de correção que nunca chutam a causa | Prompts de corrección que nunca adivinan la causa |
| `evidence.point4` | Clear labels for what Dino saw vs. what AI suggests | Indicação clara do que o Dino viu e do que a IA sugere | Etiquetas claras de lo que vio Dino y lo que sugiere la IA |
| `evidence.mockLabel` (aria) | Sketch of a sign up form with the password field masked | Desenho de um formulário de cadastro com o campo de senha mascarado | Dibujo de un formulario de registro con el campo de contraseña enmascarado |
| `evidence.network` | Network | Rede | Red |

O badge de origem usa o glossário: "Observed" → "Observado" / "Observado".

## 8. Honestidade (`#honesty`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `honesty.eyebrow` | Honest by design | Honesto por princípio | Honesto por diseño |
| `honesty.title` | A clean report isn't a guarantee. We'll say so. | Relatório sem problemas não é garantia. E a gente avisa. | Un informe sin problemas no es una garantía. Y te lo decimos. |
| `honesty.lead` | Dino tells you exactly what it tested, what it skipped and why. No ‘production ready’ badges. | O Dino diz exatamente o que testou, o que pulou e por quê. Nada de selo de “pronto para produção”. | Dino te dice exactamente qué probó, qué omitió y por qué. Nada de sellos de “listo para producción”. |
| `honesty.card1.title` | What we didn't test | O que não testamos | Lo que no probamos |
| `honesty.card1.text` | Every report lists the checks that didn't run and the reason. | Todo relatório lista as verificações que não rodaram e o motivo. | Cada informe lista las comprobaciones que no se ejecutaron y el motivo. |
| `honesty.card2.title` | Our failures aren't your bugs | Falha nossa não é bug seu | Nuestras fallas no son tus bugs |
| `honesty.card2.text` | If Dino couldn't reach your app, it says so in purple, not as a bug in your code. | Se o Dino não conseguiu acessar seu app, ele avisa em roxo, e não como um bug no seu código. | Si Dino no pudo acceder a tu app, lo dice en morado, no como un bug en tu código. |
| `honesty.card3.title` | Only apps you're allowed to test | Só apps que você pode testar | Solo apps que puedes probar |
| `honesty.card3.text` | You confirm you own the app or have permission. Private and internal addresses are blocked. | Você confirma que o app é seu ou que tem permissão. Endereços privados e internos são bloqueados. | Confirmas que la app es tuya o que tienes permiso. Las direcciones privadas e internas están bloqueadas. |

## 9. FAQ (`#faq`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `faq.eyebrow` | FAQ | Dúvidas | Preguntas frecuentes |
| `faq.title` | Questions, answered. | Perguntas, respondidas. | Preguntas, respondidas. |
| `faq.q1` | What kind of apps can Dino test? | Que tipo de app o Dino consegue testar? | ¿Qué tipo de apps puede probar Dino? |
| `faq.a1` | Any web app with a public URL. It was made for apps built with tools like Lovable, Bolt, Replit, Cursor and Claude Code, but it works the same on hand-written apps. | Qualquer app web com URL pública. Ele foi feito para apps criados com ferramentas como Lovable, Bolt, Replit, Cursor e Claude Code, mas funciona igual em apps escritos à mão. | Cualquier app web con una URL pública. Está hecho para apps creadas con herramientas como Lovable, Bolt, Replit, Cursor y Claude Code, pero funciona igual con apps escritas a mano. |
| `faq.q2` | Will Dino change anything on my site? | O Dino vai mudar alguma coisa no meu site? | ¿Dino va a cambiar algo en mi sitio? |
| `faq.a2` | Dino uses fake data and avoids anything irreversible: no real payments, no real messages, no deleting data. Still, point it at a staging or test version if you can. | O Dino usa dados falsos e evita tudo o que não tem volta: nada de pagamentos reais, mensagens reais ou apagar dados. Mesmo assim, se puder, use uma versão de teste do seu app. | Dino usa datos falsos y evita todo lo que no se puede deshacer: nada de pagos reales, mensajes reales ni borrar datos. Aun así, si puedes, usa una versión de prueba de tu app. |
| `faq.q3` | Does a clean report mean my app has no bugs? | Relatório sem problemas quer dizer que meu app não tem bugs? | ¿Un informe sin problemas significa que mi app no tiene bugs? |
| `faq.a3` | No. It means Dino found no problems in the checks it ran. Every report lists what wasn't tested so you know where to look next. | Não. Quer dizer que o Dino não encontrou problemas nas verificações que fez. Todo relatório lista o que não foi testado, para você saber onde olhar depois. | No. Significa que Dino no encontró problemas en las comprobaciones que hizo. Cada informe lista lo que no se probó, para que sepas dónde mirar después. |
| `faq.q4` | Is Dino a security audit? | O Dino é uma auditoria de segurança? | ¿Dino es una auditoría de seguridad? |
| `faq.a4` | No. Dino doesn't do penetration testing or certify security, privacy or accessibility. It finds bugs a real user would run into. | Não. O Dino não faz teste de invasão (pentest) nem certifica segurança, privacidade ou acessibilidade. Ele encontra os bugs que um usuário de verdade encontraria. | No. Dino no hace pruebas de penetración (pentesting) ni certifica seguridad, privacidad o accesibilidad. Encuentra los bugs con los que se toparía un usuario real. |
| `faq.q5` | Do I need to give Dino my password? | Preciso dar minha senha para o Dino? | ¿Tengo que darle mi contraseña a Dino? |
| `faq.a5` | No. Never give Dino the login of a real or production account. If you want the login flow tested, use a throwaway test account. | Não. Nunca passe para o Dino o login de uma conta real ou de produção. Se quiser testar o login, use uma conta de teste descartável. | No. Nunca le des a Dino el acceso de una cuenta real o de producción. Si quieres que pruebe el inicio de sesión, usa una cuenta de prueba desechable. |
| `faq.q6` | What happens to the screenshots? | O que acontece com as capturas de tela? | ¿Qué pasa con las capturas de pantalla? |
| `faq.a6` | Password, email and card fields are masked before the screenshot is saved, and screenshots are deleted after 30 days. | Os campos de senha, e-mail e cartão são mascarados antes de a captura ser salva, e as capturas são apagadas depois de 30 dias. | Los campos de contraseña, correo electrónico y tarjeta se enmascaran antes de guardar la captura, y las capturas se borran a los 30 días. |
| `faq.q7` | Can I test a site I don't own? | Posso testar um site que não é meu? | ¿Puedo probar un sitio que no es mío? |
| `faq.a7` | Only with the owner's explicit permission. Dino asks you to confirm this before every new project. | Só com a permissão explícita do dono. O Dino pede essa confirmação antes de cada projeto novo. | Solo con el permiso explícito de su dueño. Dino te pide confirmarlo antes de cada proyecto nuevo. |

O e-mail de aprovação aponta para `/#faq`. A âncora `faq` fica igual em todos os idiomas: não traduza os `id` das seções.

## 10. CTA final e rodapé

| Chave | en | pt-BR | es |
|---|---|---|---|
| `cta.title` | Let Dino break it before your users do. | Deixe o Dino quebrar antes dos seus usuários. | Deja que Dino lo rompa antes que tus usuarios. |
| `footer.tagline` | QA for apps built with AI. | QA para apps feitos com IA. | QA para apps creadas con IA. |
| `footer.howItWorks` | How it works | Como funciona | Cómo funciona |
| `footer.faq` | FAQ | Dúvidas | Preguntas |
| `footer.logIn` | Log in | Entrar | Iniciar sesión |
| `footer.copyright` | © 2026 Dino. Made with a magnifying glass. | © 2026 Dino. Feito com lupa. | © 2026 Dino. Hecho con lupa. |

O rodapé ganha o seletor de idioma ([seletor-de-idioma.md](seletor-de-idioma.md)).
