# 07 · Configurações (semana 3)

**Rota:** `/settings` (grupo `(app)`), acessada pelo menu do usuário (03 §1).
**Escopo:** perfil, aparência, projetos, dados e exclusão. "Plano e consumo" só quando houver billing (fica de fora).

## Layout

- `PageHeader`: título "Settings", descrição "Your account, your data."
- Desktop: `grid gap-10 lg:grid-cols-[200px_minmax(0,1fr)]`. Esquerda: `nav aria-label="Settings"` com links-âncora `Button variant="ghost" size="sm" className="justify-start"` ("Account", "Appearance", "Projects", "Data & privacy"), `sticky top-24`.
- Mobile: sem nav lateral; seções empilhadas.
- Cada seção: `section` com `h2 className="font-display text-xl font-semibold"`, `p text-sm text-muted-foreground`, e um `Card` com o conteúdo. `space-y-12` entre seções.

## Seções

| Seção | Conteúdo |
|---|---|
| **Account** | "Email" (texto, não editável no MVP) · "Password": `Button variant="outline" size="sm"` "Change password" → envia o link de reset (mesma action do esqueci a senha) e mostra `toast.success("Check your inbox for a link to choose a new password.")` |
| **Appearance** | `ToggleGroup type="single" variant="outline"`: "System" (`monitor`), "Light" (`sun`), "Dark" (`moon`), via `next-themes` |
| **Projects** | `Item` por projeto: nome + `UrlText` + "{n} scans"; ação `DropdownMenu` com "Delete project…" |
| **Data & privacy** | Textos: "Screenshots are deleted after 30 days." · "Dino never stores cookies, headers or page contents." · "Delete account" (`Button variant="destructive"`) |

## Exclusões (sempre `AlertDialog`)

| Ação | Título | Texto | Confirmação |
|---|---|---|---|
| Excluir projeto | "Delete {name}?" | "This deletes the project, all its scans and screenshots. This can't be undone." | Botão `destructive` "Delete project" |
| Excluir conta | "Delete your account?" | "This deletes your account, all projects, scans and screenshots. This can't be undone." | Campo: digitar o e-mail da conta; botão `destructive` "Delete account" só habilita quando bate |

Depois de excluir a conta: logout e `/` com `toast` "Your account was deleted." Depende de endpoint da Júlia (não existe ainda).

## Aceite
- [ ] Toda exclusão pede confirmação e diz que não dá para desfazer.
- [ ] Troca de tema aplica na hora e persiste.
- [ ] Em 375 px: seções empilhadas, sem nav lateral.
