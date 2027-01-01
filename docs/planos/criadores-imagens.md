# Plano: imagens nos cartões (Otto Studio)

> O verificador de sites ("scanner") saiu do código em 01/01/2027. As citações a ele, a `apps/web` e às specs antigas ficam como histórico.

Pedido do dono: "permita o Otto guardar imagens dos posts também". Decisões de produto do Fernando (16/12). Só
`apps/studio`, `apps/mcp`, `packages/shared` e `supabase/`. Scanner (`apps/web`, worker) segue congelado.

## 1. Regras (valem para todos)

| Regra | Valor |
|---|---|
| Imagens por cartão | até **10** (pendentes contam) |
| Tamanho por imagem | até **10 MB** (10 485 760 bytes) |
| Tipos | jpg, png, webp, gif, pelo **conteúdo** do arquivo (assinatura + decodificação), nunca pela extensão nem pelo `type` do navegador. SVG, HEIC e vídeo ficam fora |
| Teto por usuário | **500 MB**, medido pelos bytes **reais** no Storage (`storage.objects.metadata->>'size'`), não pelo que o cliente declara |
| Ritmo | até **200** envios por hora por usuário |
| Cartões | teto de 2000 continua igual |
| Bucket | `card-images`, **privado**, caminho `<user_id>/<card_id>/<image_id>.<ext>` e a miniatura `<user_id>/<card_id>/<image_id>.thumb.webp` |
| Metadados | localização (GPS) e o resto do EXIF **saem do original também**: o servidor regrava o arquivo (seção 3) |
| Miniatura | WebP 480 px gerada **no servidor**, não no navegador: o servidor já precisa decodificar para validar, e uma miniatura vinda do cliente seria um segundo arquivo sem checagem. Não conta nas 10 imagens, conta nos 500 MB |
| Leitura | só por **URL assinada de 10 min** (`IMAGE_URL_TTL_S = 600`), criada com a sessão do usuário |
| Segredos | nenhum service role, nem no navegador nem no servidor do studio. Tudo com a chave publishable + sessão + RLS |
| Logs | só ids e códigos de erro. **Nunca** nome de arquivo, URL assinada, caminho completo ou conteúdo |

As constantes ficam em `packages/shared/src/creators.ts` (`IMAGE_LIMITS`, `IMAGE_MIME_TYPES`, `IMAGE_URL_TTL_S`),
com teste que confere os números contra a migração (mesmo padrão de `CARD_LIMITS`).

## 2. Banco e Storage (Júlia), migração `20261217000100_creators_card_images.sql`

Aplicar só com `pnpm exec supabase migration up`. **Sem db reset, sem stop/start.** O bucket e as políticas vão na
migração (como em `20261215000400_storage.sql`), não no `config.jsonc`.

**Tabela `public.card_images`**
- `id uuid pk`, `user_id uuid not null default auth.uid()` → `auth.users on delete cascade`, `card_id uuid not null`
  → `content_cards(id) on delete cascade`.
- `storage_path text unique not null`, `thumb_path text unique not null` (gerados pelo banco, nunca pelo cliente).
- `name text` (nome original limpo para exibir: sem barras, sem caracteres de controle, até 120), `mime_type`
  (check na lista), `size_bytes bigint` (check 1..10485760), `width int`, `height int`, `is_cover bool default false`,
  `position double precision`, `status text check in ('pending','ready') default 'pending'`, `created_at`.
- Índice único parcial: **uma capa por cartão** (`unique (card_id) where is_cover`).
- RLS: `select` só do dono. **Sem** grant de insert/update/delete para `authenticated`: tudo por RPC.

**Fila de limpeza `public.card_image_cleanup`** (`user_id`, `path`, `created_at`)
- O Postgres local já bloqueia `delete` direto em `storage.objects` (trigger `protect_delete`): o arquivo só sai pela
  API do Storage. Por isso: trigger `after delete` em `card_images` (vale para cascata de cartão e de conta) grava
  `storage_path` e `thumb_path` na fila.
- RLS: o dono lê e apaga as próprias linhas. Sem insert para ninguém além do trigger.

**Bucket e políticas em `storage.objects`**
- `insert into storage.buckets ('card-images', public=false, file_size_limit=10485760, allowed_mime_types=jpeg/png/webp/gif)`.
- `select` e `delete`: `bucket_id='card-images' and (storage.foldername(name))[1] = auth.uid()::text`.
- `insert`: o mesmo **e** existe reserva `pending` do próprio usuário com `storage_path = name` ou `thumb_path = name`
  (função `security definer` `public.card_image_upload_allowed(name)`). Sem reserva, sem upload.
- **Sem `update`**: ninguém sobrescreve (upload sempre com `upsert: false`).

**RPCs (`security definer`, `search_path=''`, `grant execute` só para `authenticated`)**
1. `reserve_card_image(p_card_id, p_mime, p_size, p_name, p_width, p_height) → {id, storage_path, thumb_path}`
   - cartão é do usuário (senão `card_not_found` P0002); tipo e tamanho válidos (`invalid_image` 22023);
   - lock por usuário; apaga as próprias reservas `pending` com mais de 15 min (o trigger põe na fila);
   - `image_limit_reached` (P0001) se o cartão já tem 10; `storage_quota_reached` (P0001) se bytes reais no bucket +
     `p_size` passam de 500 MB; `rate_limited` (P0001) acima de 200 reservas na última hora;
   - gera os dois caminhos com `gen_random_uuid()`.
2. `confirm_card_image(p_id) → linha`: lê `storage.objects` dos dois caminhos; exige que existam, tamanho real
   ≤ 10 MB, `mimetype` igual ao reservado e miniatura `image/webp`. Grava o tamanho **real**. Rechecagem do teto.
   Marca `ready`. Se o cartão não tem capa, esta vira capa. Falhou: `invalid_image` (a rota apaga e cancela).
3. `delete_card_image(p_id) → boolean`: apaga a linha (o trigger enfileira os arquivos). Se era capa, a imagem
   `ready` mais antiga vira capa.
4. `set_card_cover(p_id) → boolean`: troca a capa do cartão (só `ready`).
5. `card_images_usage() → {used_bytes, limit_bytes}`: bytes reais do próprio usuário no bucket (para o aviso de
   espaço quase cheio da spec).

A regra da capa (a 1ª imagem vira capa; apagou a capa, a próxima vira) fica **só no banco** (itens 2 e 3).
A listagem no navegador é `select` em `card_images` (RLS, só `ready`) + `createSignedUrls` das miniaturas; o
caminho (`thumb_path`, `storage_path`) é lido pelo cliente para assinar, mas nunca aparece na tela nem em log.

**MCP (só leitura).** Em `mcp_list_cards`, cada cartão ganha
`images: [{name, mime_type, size_bytes, is_cover}]`, só `ready`, ordem `position`. **Sem** id da imagem, caminho,
`user_id` ou URL. `mcp_create_cards` e `mcp_update_card` não mudam.

**pgTAP** `supabase/tests/creators_images.test.sql`: dois usuários `@example.test`. Casos mínimos: B não lê linha
nem objeto de A; B não reserva no cartão de A; insert em `storage.objects` sem reserva falha; reserva de outro
usuário não vale; 11ª imagem → `image_limit_reached`; teto de 500 MB (simular `metadata.size`); uma capa por cartão;
apagar cartão → fila recebe os 2 caminhos de cada imagem; `anon` não executa nenhuma RPC nova; `mcp_list_cards`
devolve `images` sem caminho nem id.

## 3. API de envio (Júlia): `POST /api/cards/[id]/images`

Uma imagem por chamada, `multipart/form-data` campo `file`. A rota usa `createClient()` de
`src/lib/supabase/server.ts` (sessão do usuário, chave publishable).

1. Sem sessão → 401. `Origin` diferente de `NEXT_PUBLIC_SITE_URL` → 403 (anti-CSRF).
2. Sem `Content-Length` → 411. Acima de 10 MB + 64 KB → 413, **antes** de ler o corpo.
3. Lê o arquivo, confere o tamanho de novo e a **assinatura** (JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`;
   GIF `GIF87a`/`GIF89a`; WEBP `RIFF....WEBP`). Tipo vem daqui; não bate → 415 `unsupported_type`.
4. Decodifica com **sharp** (dependência nova do studio, a mesma 0.35.6 que já está no lockfile via Next):
   `limitInputPixels: 50_000_000`, `failOn: 'error'`; o formato do sharp tem que bater com a assinatura (senão 415).
   Gera a miniatura: `.rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 75 })`, 1º quadro
   no GIF.
   **Regrava o original sem metadados** (GPS, câmera etc.), no mesmo formato: `.rotate()` (aplica a orientação) e
   `jpeg({ quality: 90, mozjpeg: true })` / `png()` / `webp({ quality: 90 })` / `gif()` com `animated: true`. O sharp
   não copia EXIF se não chamarmos `withMetadata`. O tamanho que vale é o do arquivo regravado (passou de 10 MB →
   413).
5. `reserve_card_image` → upload dos dois arquivos com a sessão (`upsert: false`, `contentType` do passo 3) →
   `confirm_card_image`. Erro depois da reserva: remove o que subiu + `delete_card_image` (melhor esforço).
6. Antes de reservar, chama `drainImageCleanup` (seção 4).
7. Resposta 201: `{ image: {id, name, mime_type, size_bytes, width, height, is_cover, position, created_at, url,
   thumb_url}, usage: {used_bytes, limit_bytes} }`. As duas URLs são assinadas com a sessão (10 min). Nunca o caminho.

Erros no formato que o studio já usa: 400 `invalid_image`, 401, 403, 404 `card_not_found`, 409
`image_limit_reached`, 413 `too_large` / `storage_quota_reached`, 415 `unsupported_type`, 429 `rate_limited`,
503 genérico. Nada de stack nem mensagem do banco na resposta.

**Corpo grande no proxy.** O `src/proxy.ts` cobre `/api/*`, e o Next corta o corpo no proxy em 10 MB por padrão.
Pôr `experimental.proxyClientMaxBodySize: "11mb"` no `next.config.ts` e provar com um arquivo de **exatamente**
10 MB (o arquivo salvo tem que ter o mesmo sha256).

## 4. Limpeza sem órfãos (Júlia faz a função, Pedro chama)

`src/lib/cards/images.ts`, `drainImageCleanup(client)`: lê até 100 linhas da própria fila, chama
`storage.from('card-images').remove(paths)` com a sessão e apaga as linhas removidas. Serve no navegador e no
servidor. É chamada: na rota de envio, depois de apagar imagem, depois de apagar cartão e ao abrir o quadro.
Apagar cartão continua igual (`content_cards.delete()`); a cascata enche a fila e o dreno limpa.

Lacuna aceita na v1 (registrar no README do plano): conta apagada deixa arquivos na fila sem ninguém para drenar;
igual ao scanner hoje, fica para um job de admin.

## 5. Tela (Pedro), seguindo a spec da Marina

Spec: `docs/design/studio/imagens.md` (etapas I1 → I2 → I3; se só der uma, I1). Respostas da arquitetura ao §7 da
spec: miniatura no **servidor** (não canvas), GPS sai também do original, capa decidida no banco, campos e uso
como na seção 3 item 7.

- Cartão aberto: área de imagens com arrastar e soltar, colar (`paste` com imagem) e botão; miniaturas; marcar
  capa; apagar com confirmação; estados de envio (progresso por arquivo via XHR), erro e limite.
- Checagem no navegador (tipo e tamanho) só para avisar cedo; quem decide é o servidor.
- Quadro e calendário: a capa (miniatura) no cartão. URLs assinadas em lote (`createSignedUrls`) só das
  **miniaturas** dos cartões visíveis; a original só no cartão aberto. Ao vencer (erro no `<img>`), assina de novo
  uma vez.
- `<img>` comum, **não** `next/image` (o otimizador do Next buscaria a URL no servidor: sem necessidade e mais
  superfície). Sem `remotePatterns` novo.
- Textos en/pt-BR/es em `studio.images.*`. Nome do arquivo sempre como texto (React escapa), nunca em atributo de
  URL.

## 6. Conector (Caio)

- `apps/mcp/src/cards.ts`: `cardSchema` ganha `images` (lista de `{name, mime_type, size_bytes, is_cover}`,
  `.default([])` para aceitar API antiga). Descrição de `list_cards` diz que o Claude vê só a lista, não o
  conteúdo, e que o envio é pela web.
- Nenhuma ferramenta nova. Teste: `list_cards` repassa `images`; nome com quebra de linha ou muito longo é cortado
  em 120 na saída.
- `apps/studio/src/lib/mcp/handlers.ts` não muda se o handler já repassa o JSON do RPC; se filtra campos, Caio
  inclui `images`.

## 7. Casos de segurança (Beatriz), roteiro `docs/planos/criadores-imagens-roteiro-qa.md`

Usuários de teste só `qa.imagens.*@example.test`, apagados no fim (arquivos inclusos).

1. **Outro usuário**: B tenta ler, assinar URL, apagar, virar capa e enviar no cartão de A (rota, RPC e Storage
   direto) → tudo negado; a URL assinada de A não abre o caminho de B.
2. **Arquivo falso**: `.png` que é HTML/PDF/ZIP, SVG renomeado, JPEG truncado, poliglota → 415/400, nada fica no
   bucket.
3. **Tamanho**: 10 MB exatos passam (sha256 igual); 10 MB + 1 byte → 413; `Content-Length` mentiroso; 11ª imagem
   → 409; teto de 500 MB (simular) → 413.
4. **Tipo**: HEIC, TIFF, BMP, vídeo → 415. GIF animado passa, miniatura estática.
5. **URL vencida**: assinar com validade de 5 s no script, esperar, abrir → negado. URL do bucket sem assinatura →
   negado.
6. **Sem órfãos**: apagar imagem, apagar cartão com 3 imagens, cancelar no meio do envio → `storage.objects` sem
   nada daquele cartão depois do dreno.
7. **Bypass da rota**: reservar pela RPC e subir direto ao Storage um arquivo maior que o declarado →
   `confirm` recusa; o teto conta os bytes reais.
8. **CSRF**: POST com `Origin` de outro site → 403.
9. **Vazamento**: logs do studio e do conector sem nome de arquivo, caminho ou URL assinada; `grep` de
   `sb_secret_|service_role` no `.next/static` = 0; `list_cards` sem caminho, id de imagem nem `user_id`.

## 8. Ordem, branches e prazo

| Quem | Branch / worktree | Depende de | Estimativa |
|---|---|---|---|
| Júlia | `feat/creators-images-db` | este plano | 3–4 h |
| Caio | `feat/creators-images-mcp` | contrato da seção 2 (pode começar já) | 1 h |
| Marina | spec visual (já pedida pelo Fernando) | — | 1–2 h |
| Pedro | `feat/creators-images-ui` | spec da Marina; contrato da seção 3 (mock até a Júlia entrar) | 4–5 h |
| Beatriz | `qa/creators-images` | merges da Júlia e do Pedro | 2–3 h |
| Helena | review e merge na `main`, gate completo | cada branch | ~30 min por branch |

Total: cerca de **1 dia de trabalho** até a main com tudo junto. A troca da demo na :3000 só com o ok do Fernando.
Sem push, sem db reset, sem contas pagas, sem chaves novas.

**Gate de cada merge:** `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm format:check`, `pnpm db:test`,
`pnpm mcp:build`, `pnpm build`, `grep` de segredos em `.next/static` = 0.

## 9. Estado e ajustes para a v1

**v0 no ar (demo local, 16/12, a pedido do dono):** envio direto do navegador ao Storage, política de insert só por
pasta (`20261217000200_card_images_v0_direct_upload.sql`), sem rota, sharp, tetos, fila nem QA. A tabela
`card_images` e as RPCs da v1 já estão no banco, sem uso. Antes de qualquer lançamento público, a v1 volta inteira.

Achados da Beatriz (medindo o sharp 0.35.6) que mudam a v1:

1. A regravação do §3 muda os bytes: o arquivo guardado nunca tem o mesmo sha256. A prova do limite de 10 MB passa a
   ser "PNG de 10 MB com IDAT+IEND no fim decodifica inteiro", não o sha256.
2. Um PNG de ruído de 10 MB regrava com ~10,5 MB. O limite de 10 MB vale para o arquivo **recebido**; o regravado pode
   ir até 12 MB (subir o `file_size_limit` do bucket para 12 MiB na v1, o teto de 500 MB conta o real).
3. Na v0, um HTML enviado direto ao Storage com `Content-Type: image/png` passa: o banco não lê bytes. Só o dono
   acessa e é servido como `image/*`. A v1 fecha isso com a reserva + checagem na rota.

## 10. Claude anexa imagens pelo MCP (pedido do dono, 17/12)

Objetivo: o Claude anexa a um cartão uma imagem que o dono indicou ou que o Claude salvou em arquivo. Encaixa na v0
(o Storage é a fonte da verdade: `card-images/<user_id>/<card_id>/<15 dígitos de ms>-<8 hex>.<ext>`, capa = 1ª
por nome), então a web do Pedro mostra a imagem sem mudança.

### 10.1 Gravar em nome do dono só com o token, sem service role

O storage-api local (v1.106.5) autoriza o upload rodando um INSERT de teste em `storage.objects` **com o papel de
quem chama** e as políticas RLS. Ele passa para a política o `metadata` com `mimetype` e `contentLength` (antes) e
`size` (no fim). Isso abre uma saída **sem chave nova**:

- **Opção A, recomendada (sem chave nova):** reserva pelo token + upload com a chave publishable (papel `anon`).
  1. `mcp_reserve_card_image(p_token, p_card_id, p_mime, p_size, p_name)` (security definer) valida o token, o
     cartão do dono, tipo, tamanho, 10 por cartão (conta os objetos do Storage) e 60 por hora. Grava a reserva em
     `mcp_image_uploads` (path gerado pelo banco, validade de 5 min, uso único) e devolve `{id, path}`.
  2. Política nova `to anon` em `storage.objects` para insert: `bucket_id='card-images'` e
     `public.mcp_image_upload_allowed(name, metadata)`, que exige reserva válida para aquele `name`, mesmo
     `mimetype` e tamanho até o reservado. Sem reserva, `anon` não grava nada. Sem update, sem delete para `anon`.
  3. O servidor do studio sobe os bytes com a chave publishable (já pública) e `x-upsert: false`.
  4. `mcp_confirm_card_image(p_token, p_id)` confere em `storage.objects` o tamanho e o tipo reais e marca a
     reserva como usada.
  - Risco aceito: quem tem o token consegue reservar e subir direto, sem passar pela checagem de bytes do studio.
    Mas o token já é o dono, e o arquivo fica só na pasta privada dele.
  - **Spike obrigatório de 30 min (Júlia) antes de codar:** confirmar que o INSERT de teste do `anon` passa só com
    a política de insert. Se o storage-api exigir SELECT no `returning`, criar um select `to anon` restrito à mesma
    reserva válida. Se nem assim funcionar, parar e voltar ao Fernando com as opções abaixo.
- **Opção B (sem chave, mais lenta):** caixa de entrada no Postgres (`bytea` até 10 MB, validade de 1 dia), gravada
  pelo token. O navegador do dono, ao abrir o quadro, move para o Storage com a sessão dele e apaga a linha. A
  imagem só aparece depois que o dono abre o Studio.
- **Opção C (chave nova, precisa do ok do dono):** o studio guarda o JWT secret do projeto e assina, para cada
  envio, um JWT de 60 s do dono. Funciona com todas as políticas atuais, mas é um segredo com o poder de virar
  qualquer usuário.
- **Opção D (proibida pela regra do time):** service role no servidor do studio.

### 10.2 Ferramenta `add_card_image` (conector)

- Entrada: `{ card_id, file_path }`. `file_path` é absoluto (aceita `~/`) e aponta para um único arquivo.
- Leitura segura no conector:
  - abre o arquivo uma vez e confere pelo próprio arquivo aberto que é um arquivo comum (nada de pasta, FIFO ou
    device), com tamanho até 10 MB;
  - lê no máximo 10 MB + 1 byte;
  - não lista pasta, não aceita curinga, não segue links para fora do arquivo.
- **Bytes conferidos no conector antes de sair do Mac:** JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, GIF
  `GIF87a/89a`, WEBP `RIFF....WEBP`. Qualquer outra coisa é recusada sem enviar nada. Isso impede que um texto
  injetado num cartão faça o Claude mandar, por exemplo, uma chave SSH. A mensagem de erro não mostra o conteúdo.
- **Sem base64 na v1:** para mandar a imagem em base64, o Claude teria de escrever milhões de caracteres (10 MB viram
  ~13 MB de texto). Na prática não funciona acima de poucos KB.
- **Sem URL:** baixar de um link traz de volta o risco de SSRF (acesso a endereços internos), e não vale para a v1.
- Envio ao studio: `POST /api/mcp/cards/{id}/images`, Bearer, corpo binário, `Content-Type` do tipo detectado e
  `X-Otto-File-Name` (nome do arquivo, sem a pasta, limpo, até 120). O caminho local nunca sai do Mac.
- Limites: 10 MB, jpg/png/webp/gif pelos bytes (conector **e** servidor), 10 por cartão, **60 envios por hora** por
  usuário (no banco).

Rota no studio, com o mesmo Bearer das outras `/api/mcp/*`:
- `Content-Length` obrigatório e até 10 MB;
- assinatura conferida de novo;
- reserva, upload e confirmação, como em 10.1;
- não loga o nome do arquivo nem o caminho.

`next.config.ts`: `experimental.proxyClientMaxBodySize: "11mb"`, porque o proxy cobre `/api/mcp/*`.

`list_cards` lê as imagens direto de `storage.objects` (a fonte da v0), com `{name, mime_type, size_bytes, is_cover}`.
O nome vem de `user_metadata.name`, senão do arquivo. Reaproveita o 7fabd71 do Caio, que já está na main.

### 10.3 O que funciona em cada cliente

Deduzido do protocolo MCP: a ferramenta só recebe o texto JSON que o modelo escreve, nunca o anexo do chat. A
Beatriz confirma em 15 min por cliente antes de prometer ao dono.

| Situação | Claude Code | Claude Desktop | claude.ai (web/celular) |
|---|---|---|---|
| Imagem que já é arquivo no Mac ("anexe ~/Desktop/capa.png") | ✓ | ✓ | — |
| Arquivo arrastado para o terminal (vira caminho) | ✓ | — | — |
| Imagem colada ou arrastada para o chat | — | — | — |
| Imagem que o Claude salva em arquivo (script, ferramenta) | ✓ | — | — |

- **Colada no chat:** o modelo vê a imagem, mas não tem como repassar os bytes para a ferramenta.
- **Claude Desktop:** o conector local lê arquivos do Mac, mas os artefatos do Desktop não viram arquivo no disco.
- **claude.ai:** não usa o conector local, então nada funciona lá.
- **Imagem gerada:** o Claude não gera imagens por conta própria; "gerada pelo Claude" só funciona quando ele cria
  um arquivo (por exemplo com um script), e isso só acontece no Claude Code.

**Promessa honesta ao dono:** "No Claude Code e no Claude Desktop, diga qual arquivo do Mac anexar ao cartão. Imagem
colada no chat não dá; salve num arquivo primeiro."

### 10.4 Divisão e prazo

| Quem | O quê | Estimativa |
|---|---|---|
| Júlia | spike anon (30 min), migração (`mcp_image_uploads`, política anon, 2 RPCs, `list_cards` lendo do Storage, 60/h), rota, `proxyClientMaxBodySize`, pgTAP leve | 3 h |
| Caio | `add_card_image` (leitura segura + bytes), envio, descrição e instrução do servidor, README, testes | 2 h (pode começar com o contrato) |
| Pedro | a web já lista o Storage; recarregar as imagens ao voltar o foco para a aba | 0,5 h |
| Beatriz | teste leve: cartão de outro usuário, arquivo falso, > 10 MB, pasta como caminho, arquivo não imagem, reserva vencida, limite por hora, tabela 10.3 nos 2 clientes | 1 h |
| Helena | review, merge, gate, troca da :3000 | 45 min |

Total: cerca de 4 h de relógio, com Júlia e Caio em paralelo. **Ninguém começa antes do ok do Fernando.**
