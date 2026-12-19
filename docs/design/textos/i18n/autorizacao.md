# i18n: texto de autorização v1 (en · es · pt-BR)

**Status:** tradução da Marina (15/12/2026). **⚠️ Pendência para o advogado do dono** (§3). A origem é [autorizacao-v1.md](../autorizacao-v1.md), aprovada para o beta em 14/12/2026. Glossário em [glossario-e-tom.md](glossario-e-tom.md).
**Onde entra:** tela de nova análise (`/projects/new`), checkbox de autorização e o "Learn more" (Popover no desktop, Sheet no mobile).

As traduções são **fiéis ao sentido, frase por frase**: não somam nem tiram compromisso. Nenhuma frase ficou mais forte ("garante", "seguro") nem mais fraca que o inglês.

---

## 1. Versão curta (checkbox)

| Item | en | pt-BR | es |
|---|---|---|---|
| Rótulo (`FieldTitle`) | I own this app or have explicit permission to test it. | Este app é meu ou tenho permissão explícita para testá-lo. | Esta app es mía o tengo permiso explícito para probarla. |
| Linha abaixo (`FieldDescription`) | Dino finds bugs, but it can't promise your app is bug-free and isn't a security audit. [Learn more] | O Dino encontra bugs, mas não garante que seu app esteja livre deles e não é uma auditoria de segurança. [Saiba mais] | Dino encuentra bugs, pero no puede garantizar que tu app no tenga ninguno y no es una auditoría de seguridad. [Más información] |
| Erro (`FieldError`) | Please confirm you're allowed to test this app. | Confirme que você tem permissão para testar este app. | Confirma que tienes permiso para probar esta app. |

## 2. Versão "Learn more"

| Item | en | pt-BR | es |
|---|---|---|---|
| Título | Before Dino tests your app | Antes de o Dino testar seu app | Antes de que Dino pruebe tu app |
| Item 1 | **Only test what you're allowed to.** Confirm you own this app or have the owner's explicit permission. Don't test sites that belong to someone else. | **Teste só o que você tem permissão para testar.** Confirme que o app é seu ou que você tem permissão explícita do dono. Não teste sites de outras pessoas. | **Prueba solo lo que tienes permiso para probar.** Confirma que la app es tuya o que tienes permiso explícito de su dueño. No pruebes sitios de otras personas. |
| Item 2 | **Dino acts like a careful visitor.** It opens your app in a real browser, clicks around and uses fake data. It never makes real payments, sends real messages or deletes data, but use a test version of your app if you can. | **O Dino age como um visitante cuidadoso.** Ele abre seu app num navegador de verdade, clica pelas páginas e usa dados falsos. Ele nunca faz pagamentos reais, não envia mensagens reais nem apaga dados, mas, se puder, use uma versão de teste do seu app. | **Dino actúa como un visitante cuidadoso.** Abre tu app en un navegador real, hace clic por las páginas y usa datos falsos. Nunca hace pagos reales, no envía mensajes reales ni borra datos, pero, si puedes, usa una versión de prueba de tu app. |
| Item 3 | **Not a guarantee.** A report shows what Dino found in the checks it ran. A clean report doesn't mean your app has no bugs. | **Não é garantia.** O relatório mostra o que o Dino encontrou nas verificações que fez. Um relatório sem problemas não quer dizer que seu app não tem bugs. | **No es una garantía.** El informe muestra lo que Dino encontró en las comprobaciones que hizo. Un informe sin problemas no significa que tu app no tenga bugs. |
| Item 4 | **Not a security audit.** Dino doesn't do penetration testing or certify security, privacy or accessibility. | **Não é auditoria de segurança.** O Dino não faz teste de invasão (pentest) nem certifica segurança, privacidade ou acessibilidade. | **No es una auditoría de seguridad.** Dino no hace pruebas de penetración (pentesting) ni certifica seguridad, privacidad o accesibilidad. |
| Rodapé | By checking the box, you confirm this for this project's URL. A new URL needs a new confirmation. | Ao marcar a caixa, você confirma isso para a URL deste projeto. Uma URL nova precisa de uma nova confirmação. | Al marcar la casilla, confirmas esto para la URL de este proyecto. Una URL nueva necesita una nueva confirmación. |
| Nota de tradução (proposta A, §3) | — | Tradução de cortesia. Em caso de diferença, vale a versão em inglês. [Ver em inglês] | Traducción de cortesía. Si hay diferencias, prevalece la versión en inglés. [Ver en inglés] |

- "Ver em inglês" / "Ver en inglés" troca o conteúdo do Popover ou do Sheet para o texto em inglês, no lugar. Não sai da página nem apaga o formulário.
- A nota fica no rodapé, `text-xs text-muted-foreground`, abaixo da linha da confirmação.

## 3. Como tratar o peso jurídico (**pendência para o advogado do dono**)

**A questão:** o v1 em inglês foi aprovado para o beta e passa por advogado antes do lançamento público. O que vale quando a pessoa aceita o texto em pt ou es?

| Opção | Como funciona | A favor | Contra |
|---|---|---|---|
| **A. Inglês vale, tradução de cortesia** | O inglês é o texto válido. O pt e o es levam a nota "Tradução de cortesia…" com o link "Ver em inglês". | Um texto só para o advogado revisar agora. Rápido para o beta. | Pode não valer contra consumidor de alguns países. No Brasil, o Código de Defesa do Consumidor pede informação clara em português. **O advogado precisa confirmar se a nota basta.** |
| **B. Três versões válidas** | Cada idioma é uma versão própria do v1 (`v1` + idioma), revisada pelo advogado. Vale a do idioma em que a pessoa aceitou. | Mais clara para quem aceita e mais segura diante de leis locais. | Três textos para o advogado revisar e manter iguais. Toda mudança vira `v2` nos três. |

**Minha recomendação:**
1. **No beta fechado, usar a opção A.** São poucas pessoas e todas foram convidadas uma a uma, e o texto é curto e em linguagem simples.
2. **Antes do lançamento público, o advogado escolhe entre A e B.** Ele revisa junto com os Termos de uso, como já estava previsto para o v1.
3. **Em qualquer opção, gravar o idioma aceito.** Hoje o banco guarda `authorization_statement_version = 'v1'` e `authorization_confirmed_at`. Falta saber **em que idioma** a pessoa leu.
   - **Pendência para a Júlia/Helena:** acrescentar `authorization_locale` (`en`/`es`/`pt-BR`) ao projeto.
   - A versão continua `v1`: o texto é o mesmo, só a língua muda. Assim o `check` do banco, que só aceita `'v1'`, não muda.

**Perguntas para o advogado:**
- (1) A nota "em caso de diferença, vale o inglês" vale para consumidor no Brasil, na Espanha e na América Latina?
- (2) Se não valer, as traduções desta página servem como base da opção B?
- (3) O aceite precisa guardar mais que versão, data e idioma, por exemplo o texto completo ou o IP? Essa pergunta já estava aberta no [autorizacao-v1.md](../autorizacao-v1.md) §3.
