# Como contribuir com o Otto

Obrigado por querer ajudar! O Otto é aberto, mas **tudo passa pela aprovação do mantenedor** antes de entrar na `main`. Assim a plataforma continua segura e coerente.

> English version below.

## O que você pode enviar direto (PR)

- Correções de bugs.
- Melhorias de texto, traduções (pt-BR, en, es) e documentação.
- Testes que faltam.
- Pequenas melhorias de acessibilidade ou desempenho.

## O que precisa de issue aprovada antes

- Funcionalidades novas, telas novas ou mudanças grandes de visual.
- Mudanças no banco (migrations), no login ou nas regras de acesso.
- Dependências novas.

Abra uma issue com o modelo **"Ideia de funcionalidade"** e espere o rótulo `approved`. PR de funcionalidade sem issue aprovada pode ser fechado sem revisão, mesmo que esteja bom.

## Passo a passo

1. Faça um fork e crie uma branch a partir da `main` (`fix/nome-curto` ou `feat/nome-curto`).
2. Rode localmente (veja o [README](README.md)).
3. Antes de abrir o PR: `pnpm check` e `pnpm build` precisam passar.
4. Abra o PR usando o modelo, ligue a issue (`Closes #123`) e explique como testou.
5. O mantenedor revisa. Só ele aprova e faz o merge. Pode pedir ajustes.

## Regras que não mudam

- **Segurança vem primeiro.** Nenhum PR remove validação, RLS (regras de acesso do banco) ou checagem de login.
- **Nada de segredos.** Nunca envie `.env`, chaves, tokens ou senhas. Chaves secretas nunca usam o prefixo `NEXT_PUBLIC_`.
- **Dados de teste** usam só e-mails `@example.test`.
- **Migrations** são novas e aditivas: nunca edite uma migration que já existe.
- **Textos da interface** vão nos arquivos de tradução, nos três idiomas.
- **Seja honesto nas evidências:** não diga que testou algo que não testou.

## Falhas de segurança

Não abra issue pública. Siga o [SECURITY.md](SECURITY.md).

## Licença

Ao contribuir, você concorda que sua contribuição será distribuída sob a [AGPL-3.0](LICENSE), a mesma licença do projeto.

---

## English

Thanks for helping! Otto is open source, but **every change is approved by the maintainer** before it reaches `main`.

- **Direct PRs welcome:** bug fixes, copy, translations (pt-BR, en, es), docs, missing tests, small accessibility or performance fixes.
- **Needs an approved issue first:** new features or screens, big visual changes, database migrations, auth or access rules, new dependencies. Open a "Feature idea" issue and wait for the `approved` label.
- **Steps:** fork, branch from `main`, run `pnpm check` and `pnpm build`, open a PR with the template, link the issue, describe how you tested.
- **Never commit secrets** (`.env`, keys, tokens). Test data uses `@example.test` emails only. Never edit an existing migration.
- **Security issues:** report privately, see [SECURITY.md](SECURITY.md).
- **License:** contributions are released under [AGPL-3.0](LICENSE).
