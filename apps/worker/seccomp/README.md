# Perfil seccomp do Chromium (container `browser`)

O Chromium roda **com o sandbox ligado** (`chromiumSandbox: true`, nunca `--no-sandbox`) como `pwuser` (não-root).
O sandbox de namespaces precisa de `unshare`/`clone` com `CLONE_NEWUSER`, que o perfil padrão do Docker bloqueia.
Por isso usamos o perfil recomendado pela documentação do Playwright para Docker.

| Arquivo                  | O que é                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `chromium.upstream.json` | Cópia **sem alterações** de `utils/docker/seccomp_profile.json` do tag `v1.66.0` do `microsoft/playwright`. |
| `chromium.json`          | O que o compose usa: o upstream **mais uma regra**, liberando a syscall `chroot` (veja abaixo).             |

SHA-256 do upstream: `cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849`.
Fonte: <https://raw.githubusercontent.com/microsoft/playwright/v1.66.0/utils/docker/seccomp_profile.json>

## Desvio do upstream: `chroot`

No upstream, `chroot` só é permitido quando o container tem `CAP_SYS_CHROOT`. O sandbox do Chromium chama
`chroot("/proc/self/fdinfo/")` dentro do user namespace filho e morre com
`Check failed: sys_chroot(...) == 0` quando a syscall é barrada pelo seccomp.

Em vez de devolver `CAP_SYS_CHROOT` ao container (o que quebraria `cap_drop: [ALL]`), a derivada libera a syscall.
Ela continua exigindo capability dentro do namespace: no namespace do container o `chroot` segue negado
(`CapEff` e `CapBnd` zerados), e só o zygote do sandbox, no namespace filho, consegue usá-lo.
Um teste unitário (`src/browser-server/seccomp.test.ts`) garante que a derivada é o upstream + essa única regra.

## Atualizar

1. Baixe o perfil do tag da nova versão do Playwright para `chromium.upstream.json` e atualize o SHA-256 acima.
2. Regenere `chromium.json` (upstream + a regra `chroot`; o teste mostra a forma exata).
3. Suba o laboratório (`pnpm lab:up && pnpm lab:smoke`): se o sandbox não subir, **não** use `--no-sandbox`; escale para a Tech Lead.
