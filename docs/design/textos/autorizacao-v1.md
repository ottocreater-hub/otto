# Texto de autorização `v1`

> **Aprovado para beta (14/12/2026); revisão jurídica antes do lançamento público.** O Pedro usa este texto exatamente como está. Antes do lançamento público, ele passa por advogado junto com os Termos de uso; qualquer mudança vira `v2`.

**Versão:** v1 (aprovada para o beta fechado) · **Autora:** Marina · **Data:** 14/12/2026
**Onde entra:** tela de nova análise (`/projects/new`), ver [04-nova-analise.md](../telas/04-nova-analise.md) §2.3. O valor gravado em `projects.authorization_statement_version` é `v1`.
**Base:** spec §8 (autorização, limites de ação, transparência) e §2 (não objetivos: não garante app sem bugs, não é auditoria de segurança nem pentest).

---

## 1. Versão curta (texto do checkbox)

**Rótulo do checkbox (`FieldTitle`):**
> I own this app or have explicit permission to test it.

**Linha abaixo (`FieldDescription`):**
> Dino finds bugs, but it can't promise your app is bug-free and isn't a security audit. [Learn more](#)

**Erro se não marcar (`FieldError`):**
> Please confirm you're allowed to test this app.

Observações:
- O rótulo é o mesmo já usado no plano da semana 1 e na spec de tela, para não mudar o fluxo que o Pedro está implementando.
- "Learn more" é um `Button variant="link"` que abre o texto longo num `Popover` no desktop e num `Sheet side="bottom"` no mobile. Não sai da página nem apaga o que foi digitado.

---

## 2. Versão "Learn more" (4 linhas)

**Título:** Before Dino tests your app

> - **Only test what you're allowed to.** Confirm you own this app or have the owner's explicit permission. Don't test sites that belong to someone else.
> - **Dino acts like a careful visitor.** It opens your app in a real browser, clicks around and uses fake data. It never makes real payments, sends real messages or deletes data, but use a test version of your app if you can.
> - **Not a guarantee.** A report shows what Dino found in the checks it ran. A clean report doesn't mean your app has no bugs.
> - **Not a security audit.** Dino doesn't do penetration testing or certify security, privacy or accessibility.

Rodapé (`text-xs text-muted-foreground`):
> By checking the box, you confirm this for this project's URL. A new URL needs a new confirmation.

---

## 3. Pontos para o dono e para o jurídico

1. **Aceite registrado:** hoje o banco grava a versão (`v1`) e a data (`authorization_confirmed_at`). Se o jurídico pedir mais (IP, texto completo aceito), é mudança de back-end.
2. **Linguagem de "não garantia":** está em linguagem simples, de produto. O jurídico pode querer um termo de uso separado com a isenção formal. Esse texto **não** substitui os Termos.
3. **"Explicit permission":** não pedimos prova da permissão, só a declaração. Decisão de produto a confirmar.
4. **Mudança de texto = nova versão:** qualquer mudança aprovada vira `v2` e só vale para projetos novos (o `check` do banco hoje só aceita `'v1'`).
