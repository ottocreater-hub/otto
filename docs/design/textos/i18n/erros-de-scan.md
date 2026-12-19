# i18n: falhas de scan (`SCAN_ERROR_MESSAGES`) e tela "Dino couldn't test your app"

**Status:** proposta da Marina (15/12/2026), pedida pelo Fernando a partir da revisão da Helena no mapa único (`packages/shared/src/scan-errors.ts`, merge 668b73b).
**⚠️ Pendência para a Júlia:** o texto em inglês de `worker_lost` muda (§1). Pela regra da migration `20261215001100_sweep_worker_lost_text.sql`, a mudança no mapa precisa de **uma migration nova** que atualize o texto gravado pelo `sweep_stale_scans`.
**Resolve dois problemas:**
1. A palavra "worker" é jargão.
2. A frase "This is on our side, not a bug in your app." aparecia em todo código, inclusive quando o problema é o endereço que a pessoa digitou.

---

## 1. Motivo (`SCAN_ERROR_MESSAGES`, por `error_code`)

| Código | en | pt-BR | es |
|---|---|---|---|
| `target_blocked` | The address you entered points somewhere Dino isn't allowed to test. | O endereço que você informou aponta para um lugar que o Dino não pode testar. | La dirección que escribiste apunta a un lugar que Dino no tiene permitido probar. |
| `invalid_target` | The address you entered isn't a web address Dino can test. | O endereço que você informou não é um endereço web que o Dino consegue testar. | La dirección que escribiste no es una dirección web que Dino pueda probar. |
| `timeout` | Dino ran out of time before the test could finish. | O tempo do Dino acabou antes de o teste terminar. | A Dino se le acabó el tiempo antes de terminar la prueba. |
| `worker_lost` **(novo)** | **Dino's test stopped unexpectedly before it could finish.** | O teste do Dino parou de forma inesperada antes de terminar. | La prueba de Dino se detuvo de forma inesperada antes de terminar. |
| `internal_error` (e código nulo ou desconhecido) | Something went wrong on Dino's side while running this test. | Algo deu errado do lado do Dino durante o teste. | Algo salió mal por parte de Dino durante la prueba. |

- `worker_lost` antigo: "Dino lost the worker that was running this test." O novo diz o que a pessoa viu (o teste parou) sem falar da máquina. Ele não promete causa, porque o sweep só sabe que o scan ficou parado.
- **A web não mostra `scans.error_message`.** Ela escolhe a frase pelo `error_code`, no idioma da página. O texto gravado no banco fica só em inglês, para log e suporte. Por isso a migration da Júlia grava a frase nova **em inglês**.

## 2. Frase de apoio (a linha logo abaixo do título)

A frase muda conforme **de quem** é o problema:
- nos dois códigos de endereço, é algo que a pessoa corrige;
- nos outros três, a falha é nossa.

| Código | en | pt-BR | es |
|---|---|---|---|
| `target_blocked` | This isn't a bug in your app. For safety, Dino only visits public web addresses. | Isso não é um bug no seu app. Por segurança, o Dino só visita endereços públicos. | Esto no es un bug en tu app. Por seguridad, Dino solo visita direcciones públicas. |
| `invalid_target` | This isn't a bug in your app. Check the address saved in this project. | Isso não é um bug no seu app. Confira o endereço salvo neste projeto. | Esto no es un bug en tu app. Revisa la dirección guardada en este proyecto. |
| `timeout` · `worker_lost` · `internal_error` · nulo | This is on our side, not a bug in your app. | O problema foi do nosso lado, não é um bug no seu app. | El problema fue por nuestra parte, no es un bug en tu app. |

- `target_blocked` também acontece quando o **site manda o Dino** (por redirecionamento) para um endereço privado. "Dino only visits public web addresses" vale para os dois casos. Por isso o apoio **não** manda conferir o endereço.

## 3. O resto da tela

| Item | en | pt-BR | es |
|---|---|---|---|
| Título (`SCAN_FAILURE_TITLE`) | Dino couldn't test your app | O Dino não conseguiu testar seu app | Dino no pudo probar tu app |
| Linha fixa (`SCAN_FAILURE_FOOTNOTE`) | Nothing on your site was changed. | Nada no seu site foi alterado. | No se cambió nada en tu sitio. |
| Botão | Try again | Tentar de novo | Intentar de nuevo |
| Botão | Back to project | Voltar ao projeto | Volver al proyecto |
| Rodapé | Scan ID: {id} | ID da análise: {id} | ID del análisis: {id} |
| Badge de status `failed` | Couldn't test | Não deu para testar | No se pudo probar |
| Frase do status `failed` (`SCAN_STATUS.failed.phrase`) | Dino couldn't test your app. | O Dino não conseguiu testar seu app. | Dino no pudo probar tu app. |

- **Mudança também em inglês:** a frase do status `failed` em `lib/ui/labels.ts` (e na fundação §4) perde o "This is on our side, not a bug in your app.". Ela aparece em lista e em cabeçalho, sem o código ao lado, e não pode afirmar de quem foi a culpa.
- **Ações nos códigos de endereço (`target_blocked`, `invalid_target`):** "Try again" falha de novo do mesmo jeito. Além disso, esses dois códigos **contam no limite diário** (matriz RLS-198). Recomendação para o Pedro:
  - a ação principal vira "Back to project" (`Button size="xl"`);
  - "Try again" sai nesses dois códigos;
  - nos outros três, as ações ficam como estão.
- O roxo da tela continua em todos os códigos: é o Dino que não conseguiu testar, não um bug no app.

## 4. O que muda e com quem

| Quem | O quê |
|---|---|
| Helena/Júlia | Novo texto en de `worker_lost` em `packages/shared/src/scan-errors.ts` **e uma migration nova do sweep** com a mesma frase (regra da migration 20261215001100). |
| Pedro | Frase de apoio por código em `scan-failed.tsx` (hoje fixa). Sem "Try again" em `target_blocked`/`invalid_target`. Frase do status `failed` encurtada. Os três idiomas, conforme o plano de i18n. |
| Marina | Já atualizei a fundação §4 e §5.7 e o relatório §6 neste mesmo worktree, em inglês. |
