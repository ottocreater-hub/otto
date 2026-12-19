# Dino Studio · imagens dos posts (spec visual)

**Status:** spec da Marina (16/12/2026), para o Pedro implementar, com review da Helena.
**Pedido do dono:** "permita o Dino guardar imagens dos posts também".

**Regras de produto (Fernando).** A arquitetura é da Helena, no plano `docs/planos/criadores-imagens.md`.
- Até **10 imagens por cartão** e até **10 MB** por imagem.
- Formatos aceitos: **jpg, png, webp e gif**. O servidor valida o tipo real do arquivo.
- Bucket **privado**, aberto por URL assinada de vida curta.
- Teto de **500 MB por pessoa**.
- O upload é só pela web. O MCP só lê a lista de imagens.

**Estilo:** o mesmo de `visual-notion.md`.
- Superfícies sem sombra, `ring-1 ring-border/70`, raio `rounded-md`.
- Títulos de bloco em caixa alta pequena.
- Verde só no foco e no botão principal.

**Vale para o cartão de hoje e para o de amanhã.** O mesmo bloco serve no `Sheet` de 560 px de hoje e na página E3 (680 px), sem retrabalho.

---

## 0. Ordem (cada etapa pode ir sozinha para a main)

| Etapa | O quê | Depende de |
|---|---|---|
| **I1** | Bloco "Imagens" no cartão aberto: grade, adicionar (botão, arrastar, colar), envio, erro e limites (§1–§4) | API e bucket da Júlia |
| **I2** | Visualizador (abrir, anterior/próxima, capa, baixar, excluir) (§5) | I1 |
| **I3** | Capa no cartão do quadro e miniatura no calendário (§6) | I1 + miniatura (§7) |

Se só der para uma, faça a **I1**: ela já guarda as imagens. Até a I2 sair, as ações de capa e excluir ficam no menu `···` da miniatura.

---

## 1. Onde fica o bloco "Imagens"

- **Sheet de hoje:** logo **depois de Data** e **antes de Gancho**. A imagem é o post; fica perto do topo.
- **Página E3:** é o **primeiro bloco** depois do `hr` das propriedades, antes de GANCHO.
- **Cartão novo (`?card=new`):** o bloco aparece desabilitado até o cartão existir, porque a imagem precisa do `card_id`. Ele mostra o texto `images.saveFirst` em `text-sm text-muted-foreground`, sem área de soltar. Quando o título cria o cartão, o bloco se ativa sozinho.

```
IMAGENS                                                    3 / 10
┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐
│[Capa]  │ │        │ │ ▓▓▓▓░░ │ │   ＋   │
│  img   │ │  img   │ │ 62 %   │ │Adicionar│
│     ···│ │     ···│ │        │ │        │
└────────┘ └────────┘ └────────┘ └────────┘
JPG, PNG, WebP ou GIF · até 10 MB cada · até 10 por cartão
```

### 1.1 Cabeçalho do bloco
- `div className="flex items-baseline justify-between"`.
- Título do bloco "Imagens", com as classes de título de bloco (`text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground`). No Sheet de hoje, use o mesmo `Field`/label dos outros campos.
- À direita, o contador `text-xs tabular-nums text-muted-foreground`, com a chave `studio.card.counter` que já existe ("3 / 10"). Com 10 imagens, ele fica `text-foreground font-medium`, nunca vermelho, porque chegar ao limite não é erro.

### 1.2 Vazio (nenhuma imagem)

```
┌──────────────────────────────────────────────────────────┐
│                     🖼  Adicionar imagens                  │
│        Arraste imagens para cá, cole ou escolha arquivos.  │
└──────────────────────────────────────────────────────────┘
JPG, PNG, WebP ou GIF · até 10 MB cada · até 10 por cartão
```

- A área inteira é **um botão** (abre o seletor de arquivos): `button type="button" className="flex w-full flex-col items-center justify-center gap-1 rounded-md bg-muted/50 px-4 py-6 text-sm text-muted-foreground hover:bg-muted transition-colors duration-100 focus-visible:ring-3 focus-visible:ring-ring/50 outline-none"`. **Sem borda tracejada.**
- Linha 1: o ícone lucide `image-plus size-5` + `images.add` em `font-medium text-foreground`.
- Linha 2: `images.dropHint`. O trecho `<choose>` fica `underline underline-offset-4`. Ele faz parte do mesmo botão; não é um segundo link.
- Toque (`@media (pointer: coarse)`): a linha 2 troca para `images.dropHintTouch`, porque no celular não dá para arrastar nem colar.
- Abaixo da área, sempre: `images.formatsHint` em `mt-2 text-xs text-muted-foreground`.

### 1.3 Com imagens (grade)
- `ul role="list" className="grid grid-cols-3 gap-2 sm:grid-cols-4"`. No Sheet (560 px), use `grid-cols-3` fixo.
- **Miniatura** (`li`): `relative aspect-square overflow-hidden rounded-md bg-muted ring-1 ring-border/70 group`.
  - `button` de área inteira que abre o visualizador (I2). Antes da I2, ele abre a imagem em tamanho grande numa aba nova, pela URL assinada, com `rel="noopener noreferrer"`.
  - `img`: `size-full object-cover`, `loading="lazy" decoding="async"`, `alt` = `images.imageAlt` (n de total + nome do arquivo).
  - **Etiqueta de capa** (só na capa): `absolute top-1.5 left-1.5 inline-flex h-5 items-center rounded-sm bg-background/90 px-1.5 text-[11px] font-medium text-foreground` com `images.cover`.
  - **Menu `···`:** `Button variant="secondary" size="icon-xs" className="absolute top-1.5 right-1.5 bg-background/90"`, com aria `images.imageActions`.
    - No desktop ele aparece no hover e no foco: `opacity-0 group-hover:opacity-100 group-focus-within:opacity-100`.
    - No toque ele fica sempre visível: `[@media(pointer:coarse)]:opacity-100`.
    - Itens: "Usar como capa" (esconda na capa), "Baixar" e "Excluir imagem" (`text-destructive`, abre a confirmação do §5.3).
- **Ladrilho "＋"** (só com menos de 10 imagens): um `button` de mesmo tamanho, com `rounded-md bg-muted/50 hover:bg-muted text-muted-foreground flex flex-col items-center justify-center gap-1 text-xs`. Ele tem o ícone `plus size-5`, o texto `images.addShort` e o aria `images.add`.
- **Ordem:** a ordem de envio, da mais antiga para a mais nova. Reordenar fica fora da v1.
- **Capa:** a primeira imagem enviada vira capa sozinha. Se a capa for excluída, a próxima na ordem vira capa. **Essa regra é do back** (Júlia/Helena); o front só mostra.

---

## 2. Como adicionar (três jeitos, o mesmo fluxo)

1. **Botão:** a área vazia ou o ladrilho "＋" abrem um `input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only"`.
   - Não inclua `heic` no `accept`. No iPhone, a galeria converte para JPEG sozinha (**conferir no aparelho**).
2. **Arrastar e soltar:** vale em **toda a área do cartão aberto**, não só no bloco.
   - Arrastando arquivos (`dragenter` com `dataTransfer.types` incluindo `"Files"`), aparece uma camada:
     - `absolute inset-2 z-20 flex items-center justify-center rounded-lg bg-background/85 ring-2 ring-primary/50 backdrop-blur-[2px]`;
     - dentro dela, o ícone `image-plus size-6 text-primary` + `images.dropOverlay` (`text-sm font-medium`).
   - Ela some no `dragleave`/`drop`. Arrastar texto ou cartões do quadro **não** mostra a camada.
3. **Colar (Ctrl/⌘ V):** no `onPaste` do conteúdo do cartão, se `clipboardData.files` tiver imagens, chame `preventDefault()` e envie. Se for só texto, a colagem normal segue (inclusive dentro dos campos de texto).

Antes de enviar, o navegador confere **tipo, tamanho e quantidade** e mostra o erro na hora (§4). O servidor confere de novo; o navegador é só cortesia.

---

## 3. Estados de envio

| Estado | Miniatura | Texto |
|---|---|---|
| **Na fila / enviando** | a prévia local (`URL.createObjectURL`) com `opacity-60`; barra `absolute inset-x-1.5 bottom-1.5 h-1 rounded-full bg-background/80`, com preenchimento `bg-primary` na largura do % | `images.uploading` no `title` e no leitor de tela |
| **Processando** (100 %, esperando o servidor validar) | barra indeterminada (`animate-pulse`) | igual |
| **Pronta** | a imagem real (URL assinada) em `opacity-100`, com `transition-opacity duration-200` | — |
| **Falhou** | a prévia em `opacity-40 grayscale`, `ring-destructive/40`; no centro, `circle-alert size-5 text-destructive` + `images.failed` (`text-xs font-medium`); embaixo, os botões `ghost size="xs"` "Tentar de novo" e "Remover" | o motivo na lista de erros (§4) |
| **Não carregou** (URL vencida ou rede) | `bg-muted` com `image-off size-5 text-muted-foreground`, `images.errLoad` e o botão "Recarregar" | — |

- **URL vencida:** no `onError` da `img`, peça **uma** URL assinada nova e tente de novo em silêncio. Só se falhar de novo mostre o estado "Não carregou". A pessoa nunca vê o erro de link vencido.
- **Leitor de tela:** uma região `sr-only role="status" aria-live="polite"` no bloco. Ela anuncia `images.uploadingSummary` (no máximo a cada 2 s) e, no fim, `images.uploaded`.
- **Fechar o cartão com envio em andamento:** abre um `AlertDialog` com `images.leaveTitle`, o botão "Fechar mesmo assim" (cancela os envios) e "Continuar aqui". Nada é perdido em silêncio.
- **Quadro e calendário** não mostram o progresso; só a capa, quando ela estiver pronta.

---

## 4. Erros e limites

Os erros de arquivo aparecem **abaixo da grade**, numa lista que a pessoa fecha. Não use toast, porque toast some antes da leitura.

```
⚠ foto.heic: formato não aceito. Use JPG, PNG, WebP ou GIF.        ✕
⚠ video-bastidor.png tem mais de 10 MB.
```

- `div role="alert" className="mt-2 space-y-1 rounded-md bg-destructive/5 px-3 py-2 text-xs text-foreground"`, com uma linha por arquivo, `circle-alert size-3.5 text-destructive` antes e o botão `x` (`ghost icon-xs`, aria `images.dismiss`) no canto. A lista some quando a pessoa fecha ou envia de novo.

| Caso | Onde é pego | Comportamento | Texto |
|---|---|---|---|
| Formato fora da lista | navegador e servidor | o arquivo não entra na grade | `images.errType` |
| Mais de 10 MB | navegador e servidor | o arquivo não entra | `images.errSize` |
| Tipo real não bate (ex.: `.png` que não é imagem) | **servidor** | a miniatura vira "Falhou", sem "Tentar de novo" (só "Remover") | `images.errInvalid` |
| Passa de 10 no cartão | navegador e servidor | entram as primeiras que cabem, na ordem escolhida; o resto não entra | `images.errCount` |
| Cartão já com 10 | navegador | o ladrilho "＋" some; arrastar ou colar mostra o aviso | `images.errFull` |
| Espaço de 500 MB acabou | servidor | nada entra; o aviso fica até ser fechado | `images.errQuota` |
| Rede caiu / 5xx | navegador | miniatura "Falhou", com "Tentar de novo" | `images.errNetwork` |

- **Espaço quase cheio** (opcional, se a API devolver o uso): a partir de 80 % (400 MB), mostre `images.quotaNear` em `mt-2 text-xs text-muted-foreground`. A partir de 95 %, use `text-[var(--stage-filming-fg)]`. Os tamanhos são formatados com `Intl.NumberFormat(locale, { style: "unit", unit: "megabyte", maximumFractionDigits: 0 })`.
- **Nome do arquivo** nas mensagens: o nome original, cortado no meio se tiver mais de 40 caracteres (`inicio…fim.png`). Ele é sempre texto escapado, nunca HTML.
- Nenhum erro usa vermelho de fundo forte. Vermelho fica só no ícone e no "Excluir".

---

## 5. I2 · Visualizador

```
┌──────────────────────────────────────────────────────────────────────┐
│                                                     2 / 4      ✕     │
│   ‹                     (imagem inteira, contain)                 ›  │
│                                                                      │
│  bastidor-01.jpg · 2,4 MB · JPG         ☆ Usar como capa  ⤓ Baixar  🗑 │
└──────────────────────────────────────────────────────────────────────┘
```

- `Dialog` por cima do cartão (que continua aberto atrás). `DialogContent`: `max-w-[min(92vw,1100px)] w-full p-0 gap-0 bg-background rounded-lg shadow-xl ring-1 ring-border/60 overflow-hidden`. Overlay `bg-foreground/60`. No mobile, ocupa a tela cheia.
- Imagem: `max-h-[78svh] w-full object-contain bg-muted/40`. GIF anima só aqui.
- `DialogTitle` sr-only = `images.imageAlt`.
- Topo direito: "2 / 4" (`text-xs tabular-nums text-muted-foreground`) e ✕.
- Setas `‹ ›` (`Button variant="secondary" size="icon"`, `absolute top-1/2`), com aria `images.prev`/`images.next`. As teclas ← e → também navegam e Esc fecha. As setas somem com uma imagem só.
- Barra de baixo (`flex flex-wrap items-center gap-2 px-4 py-3 text-xs text-muted-foreground`): nome, tamanho e tipo; à direita, os botões `ghost size="sm"`:
  - "Usar como capa" (`star`). Na capa ele vira a etiqueta "Capa", desabilitada;
  - "Baixar" (`download`), um link com a URL assinada e o atributo `download`;
  - "Excluir" (`trash-2`, `text-destructive`).
- Nenhuma URL assinada vai para a barra de endereço, para o log ou para o `?card=`. O visualizador não muda a URL.

### 5.1 Capa
"Usar como capa" troca na hora (otimista) e mostra o toast curto `images.coverSet`. Se a troca falhar, ela volta ao que era e mostra o toast `images.coverError`.

### 5.2 Baixar
Baixa o arquivo original. Se a URL tiver vencido, peça outra antes.

### 5.3 Excluir imagem
`AlertDialog` com `images.deleteTitle`, `images.deleteText`, "Cancelar" e "Excluir" (`variant="destructive"`). Depois de excluir, a imagem sai da grade e aparece o toast `images.deleted`. O visualizador pula para a próxima imagem ou fecha, se era a última. Se der erro: o toast `images.deleteError`, e a imagem continua lá.

### 5.4 Excluir o cartão
Quando o cartão tem imagens, o texto da confirmação troca de `card.deleteText` para `card.deleteTextImages`, que diz quantas imagens vão junto. Assim a pessoa sabe que os arquivos também somem.

---

## 6. I3 · Capa no quadro e no calendário

### 6.1 Cartão do quadro
```
┌─────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│ ← capa, h-28, object-cover
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓[▣ 4]│ ← total de imagens (se > 1)
│ · TikTok   Ter, 16  │
│ 3 erros que todo…   │
└─────────────────────┘
```
- Só aparece **se houver capa pronta**. Sem imagem, o cartão fica como hoje (sem espaço reservado).
- `div className="relative -mx-3 -mt-3 mb-2 h-28 overflow-hidden rounded-t-md bg-muted"` (o cartão tem `p-3`; a capa encosta nas bordas de cima). Dentro, a `img` com `size-full object-cover`, `alt=""` (decorativa, porque o título vem logo abaixo), `loading="lazy"` e `draggable={false}`. O arrasto continua sendo do cartão.
- Contador (só com mais de 1 imagem): `absolute right-1.5 bottom-1.5 inline-flex h-5 items-center gap-1 rounded-sm bg-black/55 px-1.5 text-[11px] font-medium text-white tabular-nums`, com o ícone `images size-3` + o número e `sr-only` com `images.countLabel`.
- **Imagens verticais** (o padrão de TikTok e Reels) também usam `object-cover` em `h-28` e cortam no centro. Não há altura variável, para as colunas não pularem.
- No `DragOverlay` vale o mesmo, com a capa.
- Se a capa não carregar: a faixa some (`onError` → esconder), sem ícone quebrado.

### 6.2 Calendário
- `CalendarChip`: com capa, mostra uma miniatura `size-4 shrink-0 rounded-[3px] object-cover ring-1 ring-black/5` **no lugar do ponto da rede**, com `alt=""`. A rede continua no `title` do chip.
- Agenda no mobile (lista): miniatura `size-8 rounded-sm`.
- O mês usa as mesmas regras do chip.

---

## 7. Notas para a Helena e a Júlia (não são decisões minhas, são pedidos do visual)

1. **Miniatura pequena:** o quadro e o calendário não devem baixar o arquivo original (até 10 MB × 2.000 cartões).
   - Sugestão sem custo: na hora do envio, o navegador gera uma miniatura **WebP de 480 px** (canvas) e sobe junto, no mesmo caminho privado (`user_id/card_id/<id>_thumb.webp`).
   - Ela não conta no limite de 10 imagens, mas conta nos 500 MB.
   - O GIF vira miniatura do primeiro quadro.
   - A transformação de imagem do Storage hospedado é paga, por isso evitei depender dela.
2. **Localização nas fotos:** foto de celular costuma trazer a localização (GPS) nos metadados. O bucket é privado, mas, se um dia houver compartilhamento, vale limpar esses dados. A miniatura gerada por canvas já sai limpa. Fica a decisão de limpar também o original.
3. A **lista** no `list_cards` do MCP (nome, tipo, tamanho, se é capa) não tem tela; não há nada visual para o Caio.
4. A **API** precisa devolver, por imagem: `id`, `name`, `mime`, `size`, `is_cover`, `created_at` e as URLs assinadas da imagem e da miniatura. Se der, devolver também o uso total da pessoa, para o aviso de espaço quase cheio.

---

## 8. Textos (`studio.images`, novo, e 1 chave nova em `studio.card`)

| Chave | en | pt-BR | es |
|---|---|---|---|
| `title` | Images | Imagens | Imágenes |
| `add` | Add images | Adicionar imagens | Agregar imágenes |
| `addShort` | Add | Adicionar | Agregar |
| `dropHint` | Drag images here, paste them or <choose>choose files</choose>. | Arraste imagens para cá, cole ou <choose>escolha arquivos</choose>. | Arrastra imágenes aquí, pégalas o <choose>elige archivos</choose>. |
| `dropHintTouch` | Add photos from your gallery. | Adicione fotos da galeria. | Agrega fotos de tu galería. |
| `formatsHint` | JPG, PNG, WebP or GIF · up to 10 MB each · up to 10 per card | JPG, PNG, WebP ou GIF · até 10 MB cada · até 10 por cartão | JPG, PNG, WebP o GIF · hasta 10 MB cada una · hasta 10 por tarjeta |
| `saveFirst` | Give the card a title to add images. | Dê um título ao cartão para adicionar imagens. | Ponle un título a la tarjeta para agregar imágenes. |
| `dropOverlay` | Drop to add to this card | Solte para adicionar a este cartão | Suelta para agregarlas a esta tarjeta |
| `uploading` | Uploading… {percent}% | Enviando… {percent}% | Subiendo… {percent}% |
| `uploadingSummary` | {done} of {total} images uploaded | {done} de {total} imagens enviadas | {done} de {total} imágenes subidas |
| `uploaded` | {count, plural, one {# image added.} other {# images added.}} | {count, plural, one {# imagem adicionada.} other {# imagens adicionadas.}} | {count, plural, one {# imagen agregada.} other {# imágenes agregadas.}} |
| `failed` | Not uploaded | Não enviada | No se subió |
| `retry` | Try again | Tentar de novo | Reintentar |
| `remove` | Remove | Remover | Quitar |
| `dismiss` | Dismiss | Fechar aviso | Cerrar aviso |
| `cover` | Cover | Capa | Portada |
| `setCover` | Set as cover | Usar como capa | Usar como portada |
| `coverSet` | Cover updated. | Capa atualizada. | Portada actualizada. |
| `coverError` | Couldn't change the cover. Try again. | Não foi possível trocar a capa. Tente de novo. | No se pudo cambiar la portada. Inténtalo de nuevo. |
| `imageAlt` | Image {n} of {total}: {name} | Imagem {n} de {total}: {name} | Imagen {n} de {total}: {name} |
| `imageActions` | Image actions | Ações da imagem | Acciones de la imagen |
| `countLabel` | {count, plural, one {# image} other {# images}} | {count, plural, one {# imagem} other {# imagens}} | {count, plural, one {# imagen} other {# imágenes}} |
| `prev` | Previous image | Imagem anterior | Imagen anterior |
| `next` | Next image | Próxima imagem | Imagen siguiente |
| `download` | Download | Baixar | Descargar |
| `delete` | Delete image | Excluir imagem | Eliminar imagen |
| `deleteTitle` | Delete this image? | Excluir esta imagem? | ¿Eliminar esta imagen? |
| `deleteText` | The file is deleted for good. This can't be undone. | O arquivo é apagado de vez. Isso não pode ser desfeito. | El archivo se borra para siempre. Esto no se puede deshacer. |
| `deleteConfirm` | Delete | Excluir | Eliminar |
| `deleted` | Image deleted. | Imagem excluída. | Imagen eliminada. |
| `deleteError` | Couldn't delete the image. Try again. | Não foi possível excluir a imagem. Tente de novo. | No se pudo eliminar la imagen. Inténtalo de nuevo. |
| `errType` | {name}: this format isn't supported. Use JPG, PNG, WebP or GIF. | {name}: formato não aceito. Use JPG, PNG, WebP ou GIF. | {name}: este formato no es compatible. Usa JPG, PNG, WebP o GIF. |
| `errSize` | {name} is larger than 10 MB. | {name} tem mais de 10 MB. | {name} pesa más de 10 MB. |
| `errInvalid` | {name} doesn't look like a valid image. | {name} não parece ser uma imagem válida. | {name} no parece ser una imagen válida. |
| `errCount` | {count, plural, =0 {This card is full.} one {Only # more image fits on this card.} other {Only # more images fit on this card.}} The limit is 10. | {count, plural, =0 {Este cartão está cheio.} one {Só cabe mais # imagem neste cartão.} other {Só cabem mais # imagens neste cartão.}} O limite é 10. | {count, plural, =0 {Esta tarjeta está llena.} one {Solo cabe # imagen más en esta tarjeta.} other {Solo caben # imágenes más en esta tarjeta.}} El límite es 10. |
| `errFull` | This card already has 10 images. Delete one to add another. | Este cartão já tem 10 imagens. Exclua uma para adicionar outra. | Esta tarjeta ya tiene 10 imágenes. Elimina una para agregar otra. |
| `errQuota` | You've used all {max} of your storage. Delete old images to upload new ones. | Você usou todo o seu espaço de {max}. Exclua imagens antigas para enviar novas. | Usaste todo tu espacio de {max}. Elimina imágenes antiguas para subir nuevas. |
| `quotaNear` | You've used {used} of {max}. | Você usou {used} de {max}. | Usaste {used} de {max}. |
| `errNetwork` | Upload failed. Check your connection and try again. | O envio falhou. Confira sua conexão e tente de novo. | La subida falló. Revisa tu conexión e inténtalo de nuevo. |
| `errLoad` | Couldn't load | Não foi possível carregar | No se pudo cargar |
| `reload` | Reload | Recarregar | Recargar |
| `leaveTitle` | Images are still uploading. Close anyway? | Ainda há imagens sendo enviadas. Fechar mesmo assim? | Todavía se están subiendo imágenes. ¿Cerrar de todos modos? |
| `leaveConfirm` | Close anyway | Fechar mesmo assim | Cerrar de todos modos |
| `leaveCancel` | Keep uploading | Continuar aqui | Seguir subiendo |

`studio.card.deleteTextImages`:
- **en:** `{count, plural, one {The card and its image will be deleted.} other {The card and its # images will be deleted.}} This can't be undone.`
- **pt-BR:** `{count, plural, one {O cartão e a imagem dele serão apagados.} other {O cartão e as # imagens dele serão apagados.}} Isso não pode ser desfeito.`
- **es:** `{count, plural, one {La tarjeta y su imagen se eliminarán.} other {La tarjeta y sus # imágenes se eliminarán.}} Esto no se puede deshacer.`

`{max}` e `{used}` chegam já formatados ("500 MB"). `{name}` é texto puro.

---

## 9. Aceite visual (o que vou conferir)
1. **Envio:** botão, arrastar (em qualquer ponto do cartão) e colar enviam; a prévia aparece na hora com a barra de progresso; a capa é marcada sozinha na primeira imagem.
2. **Erros:** `.heic`, arquivo de 11 MB, um `.png` que não é imagem, a 11ª imagem e a rede caída mostram cada um o seu texto, nos 3 idiomas, sem quebrar a grade.
3. **10 imagens:** o "＋" some, o contador fica "10 / 10" sem vermelho e arrastar mais mostra `errFull`.
4. **Quadro:** a capa aparece só onde há imagem, `h-28`, sem pular a coluna; o arrasto pelo mouse, toque e teclado continua igual; o "▣ 4" aparece.
5. **Calendário:** a miniatura aparece no lugar do ponto, nos modos semana, mês e agenda.
6. **Link vencido:** com a URL vencida (Beatriz força), a imagem recarrega sozinha, sem erro visível.
7. **Teclado e leitor de tela:** grade, menu `···`, visualizador (← → Esc) e confirmações funcionam; o progresso é anunciado.
8. **375 px:** a grade tem 3 colunas e o `···` fica sempre visível, sem rolagem lateral.
9. **Tema escuro:** as etiquetas `bg-background/90` continuam legíveis sobre fotos claras e escuras.
