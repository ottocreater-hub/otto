# E-mail de aprovação do beta (modelo para copiar e colar)

**Status:** texto final da Marina (15/12/2026).
**Quem usa:** o dono, ao aprovar alguém da lista de espera. É o passo 3 de "Como o dono aprova" no plano semana 1 §7.13 e em `supabase/snippets/waitlist.sql`.
**Por que existe:** o sucesso da lista de espera promete "We'll email you when there's a spot for you." (decisão do dono, 15/12). Este e-mail cumpre a promessa.

---

## 1. Como usar

1. Aprove o e-mail na `beta_allowlist` (passo 2 do snippet). Mande este e-mail **só depois** disso, senão o cadastro ainda é recusado.
2. Copie o assunto e o corpo abaixo para um e-mail novo.
3. Troque os 3 campos entre `{{ }}`:
   - `{{EMAIL}}`: o e-mail aprovado, exatamente como está na `beta_allowlist`;
   - `{{SITE_URL}}`: o endereço do Dino no ar (o mesmo de `NEXT_PUBLIC_SITE_URL`, sem `/` no fim);
   - `{{SENDER_NAME}}`: o nome de quem assina.
4. Mande **um e-mail por pessoa**, com o e-mail dela no "Para". Nunca coloque várias pessoas no "Para" ou no "Cc", porque uma veria o e-mail da outra.

## 2. O modelo

**Assunto:**

```
Your spot in the Dino beta is ready
```

**Corpo:**

```
Hi there,

Good news: your spot in the Dino private beta is ready. Thanks for waiting!

Create your account here:
{{SITE_URL}}/signup

Sign up with this same email address: {{EMAIL}}
During the beta, other addresses won't get in. Right after you sign up, we'll send you a confirmation link to finish.

Then paste your app's URL. Dino clicks around like a real user and hands you the bugs, the proof, and a prompt to fix each one.

A quick heads-up: Dino finds bugs, but it can't promise your app is bug-free and isn't a security audit. Only test apps you own or have permission to test.
Learn more: {{SITE_URL}}/#faq

Questions or feedback? Just reply to this email.

{{SENDER_NAME}}
Dino
```

## 3. Regras

- **O link do cadastro não leva o e-mail** (`/signup?email=` não). Isso segue a regra da §7.13: o e-mail nunca vai para a URL. Por isso o corpo diz qual e-mail usar.
- **Texto puro**, sem imagem nem botão HTML, para funcionar em qualquer cliente de e-mail e não cair no spam.
- **"Learn more"** aponta para o FAQ da landing (`/#faq`). O texto completo do "Learn more" existe hoje só dentro do app, num popover sem URL própria ([autorizacao-v1.md](autorizacao-v1.md) §2). Para o link fazer sentido, o FAQ ganhou a pergunta "Is Dino a security audit?" ([02-landing.md](../telas/02-landing.md) §9).
  - **Enquanto a landing com o FAQ não estiver no ar**, apague a linha "Learn more: …". A frase anterior já diz o essencial, e não se manda link quebrado.
- A frase de "heads-up" é a mesma do checkbox de autorização v1 (aprovada para o beta em 14/12/2026). Se o jurídico mudar esse texto antes do lançamento público, mude aqui também.
- Sem promessas de prazo, preço ou duração do beta.
