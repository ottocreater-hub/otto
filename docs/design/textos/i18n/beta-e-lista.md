# i18n: beta fechado, lista de espera e e-mail de aprovação (en · es · pt-BR)

**Status:** proposta da Marina (15/12/2026). As origens em inglês são [cadastro-beta-fechado.md](../cadastro-beta-fechado.md) e [email-aprovacao-beta.md](../email-aprovacao-beta.md). As regras desses dois documentos valem igual nos três idiomas: resposta sempre igual, texto fixo, sem e-mail na URL. Glossário em [glossario-e-tom.md](glossario-e-tom.md).

---

## 1. Recusa no `/signup` (`BETA_CLOSED_ERROR`)

A frase tem três partes: antes do link, o link para `/waitlist` e depois do link.

| Parte | en | pt-BR | es |
|---|---|---|---|
| antes | Dino is in private beta, so sign-ups are invite-only for now. | O Dino está em beta fechado e, por enquanto, só aceita cadastros com convite. | Dino está en beta privada y, por ahora, solo acepta registros con invitación. |
| link | Join the waitlist | Entre na lista de espera | Únete a la lista de espera |
| depois | and we'll email you when there's a spot. | e vamos te avisar por e-mail quando abrir uma vaga. | y te avisaremos por correo cuando haya un lugar. |

## 2. `WaitlistForm`, landing e página `/waitlist`

| Chave | en | pt-BR | es |
|---|---|---|---|
| `WAITLIST_EMAIL_LABEL` | Email | E-mail | Correo electrónico |
| `WAITLIST_EMAIL_PLACEHOLDER` | you@example.com | voce@example.com | tu@example.com |
| `WAITLIST_BUTTON` | Join the waitlist | Entrar na lista de espera | Únete a la lista de espera |
| `WAITLIST_BUTTON_PENDING` | Joining… | Enviando… | Enviando… |
| `WAITLIST_DONE` (sempre igual) | You're on the list. We'll email you when there's a spot for you. | Você está na lista. Vamos te avisar por e-mail quando abrir uma vaga para você. | Ya estás en la lista. Te avisaremos por correo cuando haya un lugar para ti. |
| erro: campo vazio | Enter your email address. | Digite seu e-mail. | Escribe tu correo electrónico. |
| erro: e-mail inválido | Enter a valid email address. | Digite um e-mail válido. | Escribe un correo electrónico válido. |
| `RATE_LIMIT_ERROR` | Too many attempts. Please wait a few minutes and try again. | Muitas tentativas. Espere alguns minutos e tente de novo. | Demasiados intentos. Espera unos minutos y vuelve a intentarlo. |
| `WAITLIST_ERROR` | We couldn't add you to the list. Please try again. | Não conseguimos colocar você na lista. Tente de novo. | No pudimos agregarte a la lista. Inténtalo de nuevo. |
| `WAITLIST_PRIVACY_NOTE` | We'll only use your email to tell you when your spot is ready. | Só vamos usar seu e-mail para avisar quando sua vaga estiver liberada. | Solo usaremos tu correo para avisarte cuando tu lugar esté listo. |
| `WAITLIST_LANDING_NOTE` | Dino is in private beta. We'll email you when there's a spot. | O Dino está em beta fechado. Vamos te avisar por e-mail quando abrir uma vaga. | Dino está en beta privada. Te avisaremos por correo cuando haya un lugar. |
| `<title>` de `/waitlist` | Join the waitlist · Dino | Entre na lista de espera · Dino | Únete a la lista de espera · Dino |
| `WAITLIST_PAGE_TITLE` | Join the waitlist | Entre na lista de espera | Únete a la lista de espera |
| `WAITLIST_PAGE_DESCRIPTION` | Dino is in private beta. Leave your email and we'll let you know when there's a spot for you. | O Dino está em beta fechado. Deixe seu e-mail e vamos te avisar quando abrir uma vaga para você. | Dino está en beta privada. Deja tu correo y te avisaremos cuando haya un lugar para ti. |
| rodapé 1 | Got an invite? **Create an account** | Recebeu um convite? **Criar conta** | ¿Tienes una invitación? **Crear cuenta** |
| rodapé 2 | Already have an account? **Log in** | Já tem conta? **Entrar** | ¿Ya tienes cuenta? **Iniciar sesión** |

- Os dois erros de campo são os **mesmos do schema de auth**. Traduza-os uma vez só, no lugar comum, e não por tela.
- **Sem vermelho** nos erros de limite e de falha, como em inglês.
- **A resposta da action continua sendo um código**, não uma frase. Hoje a UI compara `state.message === RATE_LIMIT_ERROR`. Com três idiomas, essa comparação precisa ser por código (`rate_limited`, `failed`, `done`), e a UI escolhe a frase no idioma da página. Isso é do plano da Helena; aqui só aponto.

## 3. E-mail de aprovação do beta

O Fernando aceitou deixar em inglês. Mesmo assim, traduzir é simples, porque o dono **copia e cola** o modelo. Ficam as três versões. As regras e os 3 campos `{{ }}` são os mesmos de [email-aprovacao-beta.md](../email-aprovacao-beta.md).

**Qual idioma usar:** o do pedido da lista de espera. Hoje a tabela `waitlist` não guarda o idioma, então o dono não sabe qual usar. **Pendência para a Júlia/Helena:** gravar `locale` no `join_waitlist` (o idioma da página no momento do pedido) e mostrar essa coluna no snippet `waitlist.sql`. Sem essa coluna, mande em inglês.

**Links com idioma** (plano de i18n §1): a landing tem prefixo (`/pt`, `/es`) e o cadastro fica sem prefixo, com o idioma no cookie. Nos modelos em pt e es, use `{{SITE_URL}}/pt/signup` e `{{SITE_URL}}/pt#faq` (ou `/es/...`). O `/pt/signup` grava o idioma e leva para `/signup`, já em português. O modelo em inglês continua com `/signup` e `/#faq`.

### pt-BR

**Assunto:**
```
Sua vaga no beta do Dino está liberada
```

**Corpo:**
```
Olá,

Boa notícia: sua vaga no beta fechado do Dino está liberada. Obrigado por esperar!

Crie sua conta aqui:
{{SITE_URL}}/pt/signup

Use este mesmo e-mail no cadastro: {{EMAIL}}
Durante o beta, outros endereços não entram. Logo depois do cadastro, vamos mandar um link de confirmação para você concluir (esse e-mail chega em inglês).

Depois, é só colar a URL do seu app. O Dino navega como um usuário de verdade e entrega os bugs, as provas e um prompt para corrigir cada um.

Um aviso rápido: o Dino encontra bugs, mas não garante que seu app esteja livre deles e não é uma auditoria de segurança. Só teste apps que são seus ou que você tem permissão para testar.
Saiba mais: {{SITE_URL}}/pt#faq

Dúvidas ou sugestões? É só responder este e-mail.

{{SENDER_NAME}}
Dino
```

### es

**Asunto:**
```
Tu lugar en la beta de Dino está listo
```

**Cuerpo:**
```
Hola:

Buenas noticias: tu lugar en la beta privada de Dino está listo. ¡Gracias por esperar!

Crea tu cuenta aquí:
{{SITE_URL}}/es/signup

Regístrate con este mismo correo: {{EMAIL}}
Durante la beta, otras direcciones no podrán entrar. Justo después de registrarte, te enviaremos un enlace de confirmación para terminar (ese correo llega en inglés).

Luego pega la URL de tu app. Dino navega como un usuario real y te entrega los bugs, la evidencia y un prompt para corregir cada uno.

Un aviso rápido: Dino encuentra bugs, pero no puede garantizar que tu app no tenga ninguno y no es una auditoría de seguridad. Prueba solo apps que sean tuyas o que tengas permiso para probar.
Más información: {{SITE_URL}}/es#faq

¿Preguntas o comentarios? Solo responde a este correo.

{{SENDER_NAME}}
Dino
```

- A frase "esse e-mail chega em inglês" / "ese correo llega en inglés" existe porque o e-mail de confirmação do Supabase continua em inglês. Quando ele for traduzido, apague o parêntese.
- O "heads-up" é a tradução da linha do checkbox de autorização. Ele segue a regra jurídica de [autorizacao.md](autorizacao.md) §3: se o texto v1 mudar, mude aqui também.
