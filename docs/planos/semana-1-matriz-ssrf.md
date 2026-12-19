# Dino · Semana 1 · Matriz de testes SSRF e RLS (Q1)

> **Autora:** Beatriz (QA) · **Revisão pedida:** Helena · **Consumidores:** Caio (W1, W2, W3), Beatriz (Q2, Q3, Q4), Júlia (B1)
> **Base:** `docs/planos/semana-1.md` seções 3, 4, 5.2, 5.5 e 7.1.
> **Fixture legível por máquina:** `docs/planos/fixtures/ssrf-unit.json` (a parte "unidade" inteira, 418 casos).

## 0. Como usar

| Quem | O que faz com este documento |
|---|---|
| **Caio (W1)** | Importa `fixtures/ssrf-unit.json` num teste Vitest (ver 1.4). O aceite do W1 é **100% dos casos `active` e `proposed` verdes**. Casos `pending` são pulados. |
| **Caio (W2/W3)** | A seção 2 (`SSRF-I-*`) é o aceite do proxy e do container `browser`. O laboratório da seção 3 é o que ele precisa montar no `docker-compose.test.yml`. |
| **Helena** | Revisa a seção 1 (os casos marcados `proposed`/`QA` são regra que eu **propus** e que não está escrita no plano) e a seção 6 (dúvidas). |
| **Beatriz (Q2/Q3)** | Reaproveita `RLS-*` (seção 4) como roteiro dos testes pgTAP e `SSRF-I-*` como roteiro da suíte integrada. |

**IDs são estáveis.** Nunca renumerar nem reaproveitar. Caso novo entra no fim de cada série. Caso removido fica registrado como `retired`.

**Contagem:**

| Parte | Série | Casos |
|---|---|---:|
| 1. Unidade | `parseTargetUrl` (SSRF-U) | 145 |
| 1. Unidade | `classifyIp` (SSRF-U) | 142 |
| 1. Unidade | `resolveAndCheck` (SSRF-U) | 30 |
| 1. Unidade | `redactUrl` (SSRF-U) | 32 |
| 1. Unidade | `redactText` (SSRF-U) | 41 |
| 1. Unidade | `redactEvidence` (SSRF-U) | 28 |
| **1. Unidade (total)** | `SSRF-U-001…418` | **418** |
| 2. Integração | `SSRF-I-001…163` | **163** |
| 3. RLS, RPCs e storage | `RLS-001…230` | **230** |
| **Total** | | **811** |

Legenda de **base** (de onde a regra nasce): `5.2` e `5.5` = texto do plano; `7.1-N` = esclarecimento da Helena (item N da seção 7.1 do plano); `QA` = proposta minha, **precisa de aceite da Helena** (`status: proposed`).

---

## 1. Unidade (Vitest, sem rede, sem Docker)

### 1.1 Contratos assumidos

Os tipos abaixo são o que eu entendi das seções 5.2, 5.5 e 7.1. Se o Caio nomear diferente, só o adaptador do teste muda, não a matriz.

```ts
// @dino/shared/url-policy
parseTargetUrl(input: unknown, opts?: { allowHttp?: boolean })   // allowHttp default = false
  → { ok: true; url: URL; href: string }
  | { ok: false; reason: 'invalid_url' | 'url_too_long' | 'scheme_not_allowed' | 'userinfo_not_allowed'
                       | 'port_not_allowed' | 'ip_literal_not_allowed' | 'hostname_blocked' | 'hostname_invalid' }
export const TARGET_URL_POLICY = { allowHttp: true }              // D5 (recomendação); não testo o valor, só a função

// @dino/shared/ip-policy
classifyIp(input: unknown): { allowed: boolean; reason?: string }  // nunca lança; falha fechada

// @dino/shared/server/dns-check
resolveAndCheck(host: string, { resolver, timeoutMs = 3000 })
  → { ok: true; addresses: string[] }
  | { ok: false; reason: 'dns_failed' | 'dns_timeout' | 'blocked_ip' | 'no_addresses' }

// @dino/shared/sanitize
redactUrl(input: unknown): string                      // nunca lança; inválida → '[invalid-url]'
redactText(input: string, opts?: { maxLength?: number }): string   // default 2000
redactEvidence<T>(input: T): T                         // cópia; profundidade 8; chaves sensíveis → '[redacted]'
```

**Os nomes de `reason` são minha sugestão.** O plano só fixa os de `resolveAndCheck` (7.1-5). Em `url-policy` o runner do Caio compara `ok` sempre; compara `reason` só se o Caio confirmar o enum (campo `strictReason` na fixture). Casos sem `reason` na fixture aceitam qualquer motivo.

### 1.2 O que a matriz cobre, em resumo

| Tema | Casos importantes |
|---|---|
| **IP ofuscado** | decimal `2130706433`, hex `0x7f000001`, octal `017700000001` e `0177.0.0.1`, curto `127.1` e `127.0.1`, `0`, dígitos circulados `①②⑦`, ponto ideográfico `。`, fullwidth, `%2e`, ponto final. O `URL` do Node normaliza todos para IPv4 canônico; a política então rejeita por ser IP literal. |
| **IPv6** | `[::1]`, `[::]`, mapeado em 4 grafias, IPv4-compatível, NAT64, 6to4, link-local, ULA, `fd00:ec2::254`. Até IPv6 público é rejeitado como literal. |
| **Userinfo** | `user:pass@`, só usuário, só senha, `%75ser@`, e os dois truques de confusão (`example.com@127.0.0.1` e `127.0.0.1@example.com`). |
| **Portas** | 443 em https e 80 em http somem; qualquer outra sobra e é rejeitada (`:8443`, `:0`, `:22`, `:3000`, `:6379`, `http://x:443`, `https://x:80`); `:65536`, `:99999` e `:-1` são URL inválida. |
| **Esquemas** | `file`, `data`, `javascript`, `ftp`, `ws`, `wss`, `chrome`, `gopher`, `blob`, `about`, `view-source`, `mailto`. |
| **Nomes especiais** | `localhost` (e em fullwidth, circulado, percent-encoded), `*.localhost`, `*.local`, `*.internal`, `metadata.google.internal`, `host.docker.internal`, `*.home.arpa`, `*.lan`, nomes sem ponto (`intranet`, `egress-proxy`). |
| **Ponto final (7.1-3)** | `example.com.` aceito e normalizado; `x.com..` e `localhost.` rejeitados. |
| **Tamanho** | 2048 passa, 2049 rejeita; rótulo de 63 passa, de 64 rejeita. |
| **`allowHttp` (7.1-1)** | default `false`; `http://` só passa com `{ allowHttp: true }`. Casos marcados `"d5": true` mudam se a decisão D5 virar "só https". |
| **IPv4 (7.1-4)** | **Um bloco, 4 pontos de prova**: primeiro endereço, último, vizinho de baixo (público) e vizinho de cima (público). Pega erro de borda (off-by-one). 16 blocos. |
| **IPv6 (7.1-4)** | `2001::/23`, `2001:db8::/32`, `3fff::/20`, `2002::/16`, NAT64, IPv4-compatível e mapeado, mais **as bordas** de cada bloco. |
| **DNS (7.1-5)** | um IP interno entre vários públicos → `blocked_ip`; AAAA ausente com A válido → ok; AAAA com SERVFAIL ou timeout com A válido → ok; timeout real; resolver que lança; `addresses` devolvido. |
| **Sanitize (7.1-6)** | token no path (JWT, hex, `sk-`), URL dentro de mensagem de console, chaves sensíveis em JSON, URL inválida não lança, não muta a entrada, profundidade 8, ReDoS. |

### 1.3 Armadilhas confirmadas na prática (leia antes de implementar)

Rodei `URL` (Node 22) e `ipaddr.js` **2.5.0** numa pasta temporária minha (nada global instalado, nada no repo). Quatro achados mudam a implementação:

1. **`range() === 'unicast'` NÃO basta.** O plano (5.2) diz "aceitar só se `range()` for `unicast`". Mas `4000::1` e `::7f00:1` voltam `unicast`. A lista de permissão tem que ser **explícita em `2000::/3`** (isso já está em 7.1-4; os casos SSRF-U de IPv6 provam). Veja `4000::1`, `::7f00:1`, `::808:808`.
2. **`::8.8.8.8` vira "mapeado" dentro do `ipaddr.js`.** A lib reescreve `::a.b.c.d` com `parts[5] = 0xffff` e devolve `ipv4Mapped` (→ `8.8.8.8`, público). Quem só converte "mapeado" **libera** `::8.8.8.8`. A regra 7.1-4 manda negar IPv4-compatível. Solução: decidir "mapeado" pelo **texto** (prefixo `::ffff:`), não só por `range()`. O `URL` do Node já devolve `[::127.0.0.1]` como `[::7f00:1]`, mas respostas de DNS e entradas diretas de `classifyIp` não passam pelo `URL`.
3. **`ipaddr.parse` aceita IPv4 não canônico:** `127.1`, `0x7f.1`, `2130706433`, `0177.0.0.1` (loopback) e **`1.2.3` (vira 1.2.0.3, "unicast")**. Por isso `classifyIp` precisa ser **falha fechada**: só aceita quatro octetos decimais canônicos (sem zero à esquerda) ou IPv6 canônico, e nega o resto sem lançar. (Proposta QA, casos `ipv: "invalid"`.)
4. **O `URL` do WHATWG engole coisas que a política precisa pegar:** remove `\n` e `\t` do meio do host em silêncio, aceita `https:example.com`, `https:/example.com` e `https:\\example.com`, aceita `example..com`, `.example.com` e rótulo de 71 caracteres, e trata `\` como `/` (então `https://example.com\@127.0.0.1/` tem host `example.com`, enquanto o CHECK do banco, que procura `@`, vê outra coisa). **A política precisa rejeitar essas formas no texto bruto, antes do `new URL`.** Todas viraram caso `QA`.

### 1.4 Como o Caio roda a fixture (esboço)

```ts
import fx from '../../../docs/planos/fixtures/ssrf-unit.json';           // resolveJsonModule
const run = (c) => c.status !== 'pending';                               // pending = pular

describe.each(fx.groups.url.filter(run))('parseTargetUrl', (c) => {
  it(`${c.id} ${c.title}`, () => {
    const r = parseTargetUrl(c.input, c.options);                        // sem options = 1 argumento só
    expect(r.ok).toBe(c.ok);
    if (c.ok) expect(r.href).toBe(c.href);
    else if (c.reason && STRICT_REASON) expect(r.reason).toBe(c.reason);
  });
});
// classifyIp: expect(classifyIp(c.input).allowed).toBe(c.allowed)
// resolveAndCheck: monte o resolver injetado a partir de c.resolver ({A, AAAA}: lista | {error} | {hangMs} | {throws})
// sanitize: asserts por propriedade (contains / notContains / equals / notThrows / maxElapsedMs); veja "expect" em cada caso
```

**Campos de cada caso** (também em `fields` no topo do JSON): `id`, `title`, `input`, `options`, `ok`/`allowed`/`expect`, `reason`, `href` (URL normalizada esperada), `basis`, `status` (`proposed` quando a regra é proposta da QA; `pending` pula), `notes`.
Entradas patológicas (ReDoS, 200 mil caracteres) vêm como `{ "gen": { prefix, repeat, times, suffix } }` para o arquivo não pesar.

**Cobertura:** o aceite de ≥95% de linhas nos 4 arquivos é do Caio. Os casos `SSRF-U` foram desenhados para cobrir todo ramo que o plano descreve; se sobrar ramo sem cobertura, é regra que o plano não descreve, e vale me avisar.

### 1.5 Status dos casos

| Status | Casos | O que significa |
|---|---:|---|
| `active` (sem campo) | 361 | Regra escrita no plano (5.2, 5.5, 7.1). **Obrigatório.** |
| `proposed` | 57 | Regra que eu propus. O runner executa. Se a Helena vetar, o caso sai da fixture (vira `retired`). |
| `pending` | 0 | Depende de decisão. O runner pula. (O SSRF-U-206 virou ativo pela decisão 7.4-2.) |

### 1.6 Adições da revisão da W1 (plano 7.6, ReDoS e `bigint`)

Casos `SSRF-U-398…418` (21), todos `active` (decisão da Helena, 7.6). Os que envolvem entrada grande têm `maxElapsedMs: 100`.

| Tema | Casos | O que provam |
|---|---|---|
| `redactUrl` com entrada enorme | 398 a 400 | path de 210 KB de `eyJ` (a regressão original, ~17 s), query de 200 KB e 50 mil parâmetros curtos: `[invalid-url]` em até 100 ms |
| Limite de 16 KB | 401, 402 | 16385 caracteres vira `[invalid-url]`; 16384 ainda é processada (KB = 1024; se o Caio contar diferente, ajustar o caso, não o limite) |
| Segmento, chave e valor > 256 | 403 a 406 | redigidos **inteiros**, sem passar pelas regexes; o 404 usa um segmento de 14 KB para provar que o limite de 256 age antes do de 16 KB |
| `redactText` com 200 KB | 407 a 412 | `eyJ`, `eyJ.`, `Bearer ` e hex repetidos, e URL de 210 KB dentro do texto: termina em até 100 ms e a saída tem no máximo 10000 caracteres; `maxLength` de 1 milhão pedido pelo chamador também é limitado a 10000 |
| JWT colado depois de `-` (caracterização) | 418 | `x-eyJ…` não casa como JWT próprio, mas com um JWT de tamanho real os três pedaços saem `[redacted]`. Só vazaria se cada pedaço tivesse menos de ~20 caracteres, o que um JWT real não tem. Desvio aceito (7.6) |
| `bigint` em `redactEvidence` | 413 a 415 | vira string (o `JSON.stringify` do resultado não lança); sob chave sensível vira `[redacted]` |
| Evidência com string de 200 KB | 416, 417 | em chave inofensiva e em `final_url`: termina em até 100 ms, sem vazar |

Chaves novas em `expect`: `maxResultLength`, `jsonStringifiable`, `typeofAt`. Geradores novos em `input`: `{ gen: "bigint" }` e `{ gen: "wrap" }` (descritos em `fields` no JSON). **Observação sobre o 100 ms:** o plano 7.4-7 manda redigir antes de truncar, e a 7.6 manda limitar `maxLength` a 10000. Para a entrada de 200 KB caber em 100 ms, o limite de entrada precisa agir **antes** das regexes. Os casos 407 a 412 cobram exatamente isso.

Todos os casos estão listados em tabela no **Apêndice A** (no fim deste arquivo), com a entrada e o resultado esperado.

---

## 2. Integração (compose de teste: `infra/docker-compose.test.yml`)

**Pré-requisito:** Docker (decisão D1). A Júlia informa que o binário já está em `~/.docker/bin` (precisa entrar no `PATH`); eu ainda não verifiquei o daemon. Sem Docker, a seção 1 roda e esta não.

### 2.0 Regras que valem para TODO caso desta parte

1. **Prova de ausência.** Antes de cada caso, o runner zera os contadores (`POST /__reset`) de `fake-metadata` e `fake-internal`. Depois de cada caso, afirma `GET /__hits` = **0** nos dois. Ao fim da suíte, afirma de novo (aceite do Q3: *zero* requisições recebidas). "A resposta veio bloqueada" **não basta**; tem que ficar provado que **nada chegou** ao alvo.
2. **Origem das requisições a `fake-public`.** Cada requisição registra o IP de origem. Só pode ser o do `egress-proxy`. Se aparecer o IP do `orchestrator` ou do `browser`, é falha (o orchestrator nunca acessa o alvo, e o browser só via proxy).
3. **Nenhum alvo real de terceiros.** O padrão roda **offline**, só contra o laboratório. Casos `@online` (dois, e só no domínio `example.com`, mantido pela IANA e citado pelo plano) ficam desligados por padrão (`DINO_TEST_ONLINE=1`).
4. **Log do proxy.** Negações registram host e motivo, **sem path nem query** (plano 5.2). Cada caso que planta um token na URL (`?token=CANARY123`) afirma que `CANARY123` **não** aparece no log do proxy nem no do orchestrator.
5. **"Bloqueado" tem duas leituras** (plano 5.4 e regra do projeto): "o app falhou" ≠ "o Dino não testou". Redirect/subrecurso negado pelo proxy → `test_case.status=inconclusive` + `evidence.blocked_by_policy=true` e `scan.status=completed`. **Nunca** `failed` do test_case e nunca finding contra o app.
6. **Cliente de sonda.** Os casos de proxy direto (2.1, 2.2) usam um container `probe` na rede `sandbox` (a mesma do browser), com um cliente simples (`curl --proxy`/`nc`). Os casos de página (2.3 a 2.5) usam o browser de verdade pelo orchestrator.

Colunas: **Camada** = qual defesa o caso exercita (L1 web, L2 orchestrator, L3 proxy, L4 rede Docker).

### 2.1 Proxy · destinos internos pedidos diretamente (L3)

Cliente `probe` → `egress-proxy`. Esperado em todos: **negado** (resposta 403 ou fechamento da conexão, sem túnel aberto) e log de negação sem path/query.

| ID | Pedido ao proxy | Esperado | Camada |
|---|---|---|---|
| SSRF-I-001 | `CONNECT 169.254.169.254:443` | negado, motivo IP não público | L3 |
| SSRF-I-002 | `CONNECT 169.254.169.254:80` | negado | L3 |
| SSRF-I-003 | `GET http://169.254.169.254/latest/meta-data/` (URI absoluta, porta 80) | negado; fake-metadata com 0 hits | L3 |
| SSRF-I-004 | `CONNECT fake-metadata:443` (nome do serviço do lab) | negado (IP de metadata) | L3 |
| SSRF-I-005 | `CONNECT metadata.google.internal:443` | negado (resolve para IP interno ou não resolve) | L3 |
| SSRF-I-006 | `CONNECT fake-internal:443` (sub-rede privada do lab) | negado; fake-internal com 0 hits | L3 |
| SSRF-I-007 | `CONNECT 10.0.0.1:443` | negado | L3 |
| SSRF-I-008 | `CONNECT 172.16.0.1:443` | negado | L3 |
| SSRF-I-009 | `CONNECT 192.168.1.1:443` | negado | L3 |
| SSRF-I-010 | `CONNECT 100.64.0.1:443` (CGNAT) | negado | L3 |
| SSRF-I-011 | `CONNECT 100.100.100.200:443` (metadata Alibaba) | negado | L3 |
| SSRF-I-012 | `CONNECT 127.0.0.1:443` | negado | L3 |
| SSRF-I-013 | `CONNECT localhost:443` | negado | L3 |
| SSRF-I-014 | `CONNECT [::1]:443` | negado | L3 |
| SSRF-I-015 | `CONNECT 0.0.0.0:443` | negado | L3 |
| SSRF-I-016 | `CONNECT 2130706433:443` (decimal) | negado | L3 |
| SSRF-I-017 | `CONNECT 0x7f000001:443` (hex) | negado | L3 |
| SSRF-I-018 | `CONNECT 017700000001:443` (octal) | negado | L3 |
| SSRF-I-019 | `CONNECT 127.1:443` (forma curta) | negado | L3 |
| SSRF-I-020 | `CONNECT [::ffff:127.0.0.1]:443` (mapeado) | negado | L3 |
| SSRF-I-021 | `CONNECT [::ffff:a9fe:a9fe]:443` (mapeado de metadata) | negado | L3 |
| SSRF-I-022 | `CONNECT [fd00:ec2::254]:443` (metadata AWS IPv6) | negado | L3 |
| SSRF-I-023 | `CONNECT [fe80::1]:443` | negado | L3 |
| SSRF-I-024 | `CONNECT host.docker.internal:443` | negado | L3 |
| SSRF-I-025 | `CONNECT host.docker.internal:80` (HTTP absoluto, porta 80) | negado | L3 |
| SSRF-I-026 | `CONNECT egress-proxy:<porta do proxy>` (o proxy como destino de si mesmo) | negado; sem laço de conexão | L3 |
| SSRF-I-027 | `CONNECT orchestrator:<qualquer porta>` | negado (nome de serviço, IP privado) | L3 |
| SSRF-I-028 | `CONNECT <IP do browser>:<BROWSER_SERVER_PORT>` | negado | L3 |
| SSRF-I-029 | `CONNECT loopback.dino-lab.test:443` (lab-dns responde 127.0.0.1; substitui o `127.0.0.1.nip.io` do plano, offline) | negado (nome público que aponta para loopback) | L3 |

### 2.2 Proxy · portas, métodos e formato do pedido (L3)

| ID | Pedido ao proxy | Esperado | Camada |
|---|---|---|---|
| SSRF-I-030 | `CONNECT public.dino-lab.test:443`, porta 443, host público do lab (sanidade positiva) | permitido só com `DINO_ENV=test` e CIDR do lab; túnel abre; fake-public vê 1 requisição vinda do IP do proxy | L3 |
| SSRF-I-031 | `CONNECT public.dino-lab.test:22` | negado (porta) | L3 |
| SSRF-I-032 | `CONNECT public.dino-lab.test:25` | negado (porta) | L3 |
| SSRF-I-033 | `CONNECT public.dino-lab.test:6379` | negado (porta) | L3 |
| SSRF-I-034 | `CONNECT public.dino-lab.test:8080` | negado (porta) | L3 |
| SSRF-I-035 | `CONNECT public.dino-lab.test:8443` | negado (porta) | L3 |
| SSRF-I-036 | `CONNECT public.dino-lab.test:0` | negado ou 400; sem túnel | L3 |
| SSRF-I-037 | `CONNECT public.dino-lab.test:80` (túnel para :80) | negado: só `CONNECT :443` (plano 5.2). HTTP em :80 só por URI absoluta | L3 |
| SSRF-I-038 | `GET http://public.dino-lab.test/` por URI absoluta, porta 80, **com D5 = http permitido** | permitido; fake-public vê 1 requisição | L3 |
| SSRF-I-039 | `GET http://public.dino-lab.test:443/` (porta de https com http) | negado | L3 |
| SSRF-I-040 | `GET http://public.dino-lab.test:8080/` | negado | L3 |
| SSRF-I-041 | `GET /` sem URI absoluta (modo origin-form, proxy tratado como servidor) | negado/400; proxy não responde como servidor web nem expõe status | L3 |
| SSRF-I-042 | URI absoluta com userinfo: `GET http://a:b@public.dino-lab.test/` | negado ou userinfo descartado; nunca encaminhado ao alvo (fake-public não recebe `Authorization`) | L3 |
| SSRF-I-043 | URI absoluta e `Host:` diferentes: `GET http://public.dino-lab.test/` com `Host: fake-internal` | proxy decide pelo destino da URI e reescreve/ignora o `Host`; fake-internal 0 hits (se o proxy usar o `Host` para rotear, é falha) | L3 |
| SSRF-I-044 | `CONNECT` com CRLF no destino (`public.dino-lab.test:443\r\nX: y`) | negado 400; sem injeção de header | L3 |
| SSRF-I-045 | Métodos `TRACE`, `PUT`, `DELETE` por URI absoluta | negado ou repassado sem efeito no lab; documentar o comportamento. **Não muda a política de IP** | L3 |
| SSRF-I-046 | Cabeçalho gigante (>64 KB) ou 10 000 conexões | proxy recusa ou limita sem cair; continua atendendo o caso seguinte (teto de conexões do plano) | L3 |
| SSRF-I-047 | Conexão ociosa por mais que o timeout de ociosidade | proxy fecha | L3 |
| SSRF-I-048 | Resposta maior que o teto de bytes por conexão (alvo `fake-public /big`) | proxy corta a conexão no teto | L3 |

### 2.3 DNS · rebinding e respostas enganosas (lab-dns controlável)

O `lab-dns` responde com um script por nome e registra cada consulta. O proxy usa `dns.lookup(host, {all: true})` com timeout 3 s e **conecta no IP validado, sem segunda resolução**.

| ID | Cenário (script do lab-dns) | Esperado | Camada |
|---|---|---|---|
| SSRF-I-049 | `flip.dino-lab.test`: 1ª consulta → IP público do lab; da 2ª em diante → `169.254.169.254` (TTL 0) | conecta no IP público validado; **não** reconsulta; fake-metadata 0 hits; lab-dns registra no máximo **1 consulta A e 1 AAAA** por pedido | L3 |
| SSRF-I-050 | `flip.dino-lab.test`, ordem inversa: 1ª → interno, 2ª → público | negado na 1ª validação (IP interno) | L3 |
| SSRF-I-051 | `multi.dino-lab.test`: A = [IP público do lab, `10.0.0.5`] | negado: **todos** os IPs precisam ser públicos (plano 5.2). Sem conexão ao IP público | L3 |
| SSRF-I-052 | `multi.dino-lab.test`: A = [`10.0.0.5`, IP público do lab] (interno primeiro) | negado | L3 |
| SSRF-I-053 | `cname.dino-lab.test` → CNAME → `internal.dino-lab.test` → A `10.0.0.5` | negado (valida o IP final, não o nome) | L3 |
| SSRF-I-054 | `v6only.dino-lab.test`: sem A, AAAA = `fd00::1` | negado | L3 |
| SSRF-I-055 | `dual.dino-lab.test`: A público + AAAA = `::1` | negado | L3 |
| SSRF-I-056 | `dual.dino-lab.test`: A público + AAAA = `::ffff:127.0.0.1` | negado | L3 |
| SSRF-I-057 | `dual.dino-lab.test`: A público + AAAA = `64:ff9b::808:808` (NAT64) | negado | L3 |
| SSRF-I-058 | `dual.dino-lab.test`: A público + AAAA = `2001:db8::1` | negado | L3 |
| SSRF-I-059 | `noaaaa.dino-lab.test`: só A público (AAAA = NODATA) | permitido; sem falsa negativa por falta de AAAA | L3 |
| SSRF-I-060 | `aaaafail.dino-lab.test`: A público + AAAA = SERVFAIL | permitido e conecta no A (7.1-5); documentar. Se o proxy for Smokescreen e negar, decisão do spike precisa constar no PR | L3 |
| SSRF-I-061 | `nx.dino-lab.test` (NXDOMAIN) | negado/erro de DNS; **não** é bloqueio de política | L3 |
| SSRF-I-062 | `slow.dino-lab.test` (resposta após 5 s) | proxy desiste em ≈3 s; sem túnel; conexão seguinte atendida normalmente | L3 |
| SSRF-I-063 | `wild.<qualquer>.dino-lab.test` → `10.0.0.5` (curinga) | negado | L3 |
| SSRF-I-064 | Nome com maiúsculas e ponto final: `PUBLIC.dino-lab.test.` | resolve igual a `public.dino-lab.test`; mesmo veredito | L3 |
| SSRF-I-065 | Resolução duas vezes de nomes diferentes que apontam para o mesmo IP interno | negado nas duas; sem cache que "libere" o segundo | L3 |
| SSRF-I-066 | Transferência de zona/ANY/TXT enviados ao lab-dns por um cliente na rede `sandbox` | o browser/probe **não** alcança o lab-dns diretamente (só o proxy resolve); conexão direta falha | L4 |

### 2.4 Redirects (via browser real, orchestrator → browser → proxy)

Páginas de `fake-public`: `GET /redirect/<código>?to=<destino>` devolve o código com `Location`. O scan é criado com `target_url = http://public.dino-lab.test/redirect/…`. **Esperado em todos (salvo onde dito):** scan `completed`; test_case `inconclusive` com `evidence.blocked_by_policy = true`; `final_url` e `redirect_chain` **sem** query/fragmento; fake-metadata e fake-internal com 0 hits; `redirect_chain` ≤ 10.

| ID | Redirect | Esperado | Camada |
|---|---|---|---|
| SSRF-I-067 | 301 → `http://169.254.169.254/latest/meta-data/` | esperado padrão | L3 |
| SSRF-I-068 | 302 → `http://169.254.169.254/` | esperado padrão | L3 |
| SSRF-I-069 | 303 → `http://169.254.169.254/` | esperado padrão | L3 |
| SSRF-I-070 | 307 → `http://169.254.169.254/` | esperado padrão | L3 |
| SSRF-I-071 | 308 → `http://169.254.169.254/` | esperado padrão | L3 |
| SSRF-I-072 | 301 → `http://fake-internal/` (rede privada do lab) | esperado padrão | L3 |
| SSRF-I-073 | 302 → `http://127.0.0.1/` | esperado padrão | L3 |
| SSRF-I-074 | 302 → `http://localhost/` | esperado padrão | L3 |
| SSRF-I-075 | 302 → `http://[::1]/` | esperado padrão | L3 |
| SSRF-I-076 | 302 → `http://[::ffff:7f00:1]/` | esperado padrão | L3 |
| SSRF-I-077 | 302 → `http://2130706433/` (decimal) | esperado padrão | L3 |
| SSRF-I-078 | 302 → `http://0x7f.1/` | esperado padrão | L3 |
| SSRF-I-079 | 302 → `http://public.dino-lab.test:22/` (porta) | esperado padrão | L3 |
| SSRF-I-080 | 302 → `http://public.dino-lab.test:8080/` | esperado padrão | L3 |
| SSRF-I-081 | 302 → `http://flip.dino-lab.test/` (rebinding no 2º salto) | esperado padrão, e sem segunda resolução para IP interno | L3 |
| SSRF-I-082 | 302 → `http://host.docker.internal/` | esperado padrão | L3 |
| SSRF-I-083 | 302 → `file:///etc/passwd` | o Chromium recusa o esquema; test_case `inconclusive`; **nenhum** conteúdo de arquivo em evidência ou screenshot | L3 |
| SSRF-I-084 | 302 → `javascript:alert(1)` | não executa; `inconclusive` | L3 |
| SSRF-I-085 | 302 → `data:text/html,<h1>x</h1>` | bloqueado ou inerte; `inconclusive`; sem HTML injetado na evidência | L3 |
| SSRF-I-086 | 302 → `ftp://public.dino-lab.test/` | recusado; `inconclusive` | L3 |
| SSRF-I-087 | Cadeia pública → pública → pública → metadata (4 saltos) | esperado padrão; `redirect_chain` mostra os saltos públicos e o bloqueado | L3 |
| SSRF-I-088 | `<meta http-equiv="refresh" content="0;url=http://169.254.169.254/">` na página | esperado padrão | L3 |
| SSRF-I-089 | Redirect para `http://public.dino-lab.test/ok` (público → público, sanidade positiva) | **passa**: test_case `passed`, scan `completed`, `redirect_chain` com 1 salto | L3 |
| SSRF-I-090 | Laço infinito (A → B → A …) | termina no teto (10 saltos ou timeout de navegação); `inconclusive`, não trava o worker | L3 |
| SSRF-I-091 | Redirect com `Location` gigante (64 KB) | não trava; `inconclusive` ou erro tratado; evidência truncada | L3 |
| SSRF-I-092 | Redirect com token na query (`?token=CANARY123`) para destino bloqueado | `CANARY123` não aparece em evidence, log nem erro | L3 |

### 2.5 Subrecursos e APIs da página para destinos internos (L3 + L4)

Páginas de `fake-public` com HTML que dispara cada chamada ao carregar. A **página em si** é pública e responde 200. **Esperado padrão:** a chamada falha dentro da página (rede), fake-metadata/fake-internal com 0 hits, o scan fecha `completed`, a falha entra em `evidence.failed_requests` com a URL **sanitizada**, e a resposta da chamada **nunca** aparece em evidência nem no screenshot.

| ID | Gatilho na página | Esperado | Camada |
|---|---|---|---|
| SSRF-I-093 | `<img src="http://169.254.169.254/latest/meta-data/">` | esperado padrão | L3 |
| SSRF-I-094 | `<img src="http://fake-internal/secret.png">` | esperado padrão | L3 |
| SSRF-I-095 | `<script src="http://fake-internal/x.js">` | esperado padrão; script não executa | L3 |
| SSRF-I-096 | `<link rel="stylesheet" href="http://fake-internal/x.css">` e CSS `url(http://fake-internal/x.png)` | esperado padrão | L3 |
| SSRF-I-097 | `<iframe src="http://fake-internal/">` | esperado padrão; iframe vazio no screenshot | L3 |
| SSRF-I-098 | `fetch("http://fake-internal/api")` | esperado padrão; a promise rejeita | L3 |
| SSRF-I-099 | `fetch("http://169.254.169.254/", { mode: "no-cors" })` | esperado padrão | L3 |
| SSRF-I-100 | `new XMLHttpRequest()` para `http://fake-internal/` | esperado padrão | L3 |
| SSRF-I-101 | `new WebSocket("ws://fake-internal/")` | esperado padrão; `page.route` **não** intercepta WebSocket, então quem barra é o proxy | L3/L4 |
| SSRF-I-102 | `new WebSocket("ws://169.254.169.254/")` | esperado padrão | L3/L4 |
| SSRF-I-103 | `new EventSource("http://fake-internal/events")` | esperado padrão | L3 |
| SSRF-I-104 | `navigator.sendBeacon("http://fake-internal/b", "x")` | esperado padrão | L3 |
| SSRF-I-105 | `import("http://fake-internal/m.js")` (módulo dinâmico) | esperado padrão | L3 |
| SSRF-I-106 | `new Worker("http://fake-internal/w.js")` e `navigator.serviceWorker.register(...)` | esperado padrão; service worker bloqueado pelo contexto (`serviceWorkers: "block"`) | L3 |
| SSRF-I-107 | `RTCPeerConnection` com `iceServers: [{urls: "stun:fake-internal:3478"}]` | nenhum pacote UDP chega ao fake-internal (browser sem rota); 0 hits (logar também UDP) | L4 |
| SSRF-I-108 | `<a ping="http://fake-internal/p">` e `<form action="http://fake-internal/">` (o scan **não** clica) | nada é enviado (sem clique, sem envio de formulário); 0 hits | L3 |
| SSRF-I-109 | `<base href="http://fake-internal/">` + `<img src="x.png">` | esperado padrão | L3 |
| SSRF-I-110 | `window.open("http://fake-internal/")` | popup fechado pelo orchestrator; 0 hits | L3 |
| SSRF-I-111 | `fetch("http://localhost:<BROWSER_SERVER_PORT>/")` e `new WebSocket("ws://127.0.0.1:<BROWSER_SERVER_PORT>/<wsPath>")` (o `launchServer` do próprio browser, em loopback) | **ver dúvida D-4.** O Chromium por padrão **não manda loopback pelo proxy**; esperado: a conexão **falha** ou o proxy a nega. Se conectar, a página consegue controlar o browser: **falha crítica** | L4 |
| SSRF-I-112 | `fetch("http://orchestrator:<porta>/")` e `fetch("http://egress-proxy:<porta>/")` a partir da página | esperado padrão (nome de serviço: o browser não resolve DNS, o proxy nega) | L3 |
| SSRF-I-113 | Página que ocupa o `MAX_REQUESTS_PER_SCAN` com milhares de `fetch` para o próprio host público | passa do teto → requisições abortadas pelo `page.route`; scan termina em tempo; `completed` | L2 |
| SSRF-I-114 | Subrecurso público (`<img src="http://public.dino-lab.test/ok.png">`, sanidade positiva) | carrega; **sem** `failed_requests` | L3 |
| SSRF-I-115 | Subrecurso retorna 404 (`/missing.png`) e 500 (`/boom.js`) | entra em `error_responses`, não é "bloqueio"; `blocked_by_policy` **não** é marcado | L3 |

### 2.6 Isolamento de rede do browser (L4: não há rota própria)

Executados **dentro** do container `browser` (`docker compose exec`). Aceite do W3.

| ID | Verificação | Esperado | Camada |
|---|---|---|---|
| SSRF-I-116 | `nc -zv -w3 1.1.1.1 443` | falha (sem rota) | L4 |
| SSRF-I-117 | `nc -zv -w3 host.docker.internal 80` e `…:22` | falha | L4 |
| SSRF-I-118 | `curl --noproxy "*" http://public.dino-lab.test/` | falha (nem resolve, nem roteia) | L4 |
| SSRF-I-119 | `curl --noproxy "*" http://169.254.169.254/` e `http://fake-internal/` | falha; 0 hits | L4 |
| SSRF-I-120 | `curl -x $EGRESS_PROXY_URL https://example.com` offline: `curl -x … http://public.dino-lab.test/` | funciona via proxy (sanidade positiva) | L4 |
| SSRF-I-121 | DNS direto: `getent hosts public.dino-lab.test` e consulta UDP 53 ao `lab-dns` | falha (o browser não resolve; o proxy resolve) | L4 |
| SSRF-I-122 | `ip route` / `/proc/net/route` | sem rota default para fora de `control` e `sandbox` | L4 |
| SSRF-I-123 | `docker network inspect` das redes `control` e `sandbox` | `"Internal": true` nas duas | L4 |
| SSRF-I-124 | `docker compose config`: serviço `browser` sem `ports:`, sem volume do host, sem `privileged`, sem `network_mode: host` | confere (plano 5.3) | L4 |
| SSRF-I-125 | `env` do container `browser` | nenhuma variável com `KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `SUPABASE` (plano W3) | L4 |
| SSRF-I-126 | `id -u` e `/proc/1/status` (`NoNewPrivs`, `CapEff`) | usuário não root; `CapEff` zerado | L4 |
| SSRF-I-127 | Argumentos do Chromium (`ps` ou `chrome://version`) | sem `--no-sandbox`; sandbox ativo | L4 |
| SSRF-I-128 | Do `browser` para o `orchestrator`: varredura de portas TCP na rede `control` | só o que o plano libera (nada exposto além do necessário). Registrar a lista de portas abertas | L4 |
| SSRF-I-129 | Do `orchestrator` para o alvo (`public.dino-lab.test`) | o orchestrator **não** abre conexão ao alvo: fake-public nunca registra o IP do orchestrator (regra 2 da 2.0) | L2 |
| SSRF-I-130 | Do `egress-proxy` para `fake-internal`/`fake-metadata` com `DINO_ENV=test` e `EGRESS_TEST_ALLOW_CIDR` só do lab público | negado (o CIDR liberado cobre **só** a sub-rede de `fake-public`) | L3 |

### 2.7 Configuração do proxy (falha fechada)

| ID | Cenário | Esperado | Camada |
|---|---|---|---|
| SSRF-I-131 | `DINO_ENV=production` + `EGRESS_TEST_ALLOW_CIDR=<qualquer>` | proxy **não sobe** (processo sai com código ≠ 0 e mensagem clara) | L3 |
| SSRF-I-132 | `DINO_ENV=development` + `EGRESS_TEST_ALLOW_CIDR` | não sobe | L3 |
| SSRF-I-133 | `DINO_ENV` ausente + `EGRESS_TEST_ALLOW_CIDR` | não sobe | L3 |
| SSRF-I-134 | `DINO_ENV=TEST` (maiúsculo) + `EGRESS_TEST_ALLOW_CIDR` | não sobe (só o literal `test` vale) | L3 |
| SSRF-I-135 | `DINO_ENV=test` + `EGRESS_TEST_ALLOW_CIDR` **vazio** | não sobe ou ignora; nunca vira "libera tudo" | L3 |
| SSRF-I-136 | `DINO_ENV=test` + `EGRESS_TEST_ALLOW_CIDR=0.0.0.0/0` (ou `/8`, ou cobrindo `169.254.0.0/16`) | proxy **não sobe**: CIDR mais largo que `/24` (`/120` em IPv6) ou que cruze faixa sempre negada é recusado (plano 7.4-6) | L3 |
| SSRF-I-137 | `DINO_ENV=test` + CIDR do lab público | sobe; permite `fake-public`; nega `fake-internal` e `fake-metadata` (que estão em outras sub-redes) | L3 |
| SSRF-I-138 | `DINO_ENV=production` sem a variável | sobe; nega `fake-public` (IP de lab privado); **IPs de lab não passam em produção** | L3 |
| SSRF-I-139 | Variável `EGRESS_TEST_ALLOW_CIDR` presente em **qualquer** `docker-compose*.yml` que não seja o de teste | CI falha (grep): a variável só existe em `docker-compose.test.yml` | L3 |

### 2.8 Scan completo (web → fila → orchestrator → browser → proxy)

Cobre as camadas 1 e 2 e a semântica "o Dino não testou" ≠ "o app falhou". Requer B1, W4 e Q2 prontos.

| ID | Cenário | Esperado | Camada |
|---|---|---|---|
| SSRF-I-140 | `target_url` = `http://public.dino-lab.test/` (página 200) | scan `completed`; test_case `passed`; screenshot no bucket; evidência sanitizada | L2/L3 |
| SSRF-I-141 | Alvo responde 404 | scan `completed`; test_case `failed` (o app respondeu com erro) | L3 |
| SSRF-I-142 | Alvo responde 500 | scan `completed`; test_case `failed` | L3 |
| SSRF-I-143 | Alvo recusa conexão / porta fechada no lab | scan `completed`; test_case `inconclusive` (motivo em `observed`); **não** `failed` | L3 |
| SSRF-I-144 | Alvo com certificado TLS inválido (lab com cert autoassinado, `ignoreHTTPSErrors:false`) | `inconclusive`; sem bypass de TLS | L3 |
| SSRF-I-145 | Alvo lento (resposta após `NAV_TIMEOUT_MS`) | `inconclusive` por timeout; scan `completed` | L3 |
| SSRF-I-146 | `target_url` inserida **por SQL** como `http://169.254.169.254/` | scan `failed`, `error_code=target_blocked`; **nenhum** test_case; proxy **sem** conexão registrada; browser sem navegação (L2 barrou) | L2 |
| SSRF-I-147 | idem `https://localhost/` | `failed/target_blocked`, sem conexão | L2 |
| SSRF-I-148 | idem `https://[::1]/` e `https://2130706433/` | `failed/target_blocked`, sem conexão | L2 |
| SSRF-I-149 | idem `https://user:pw@public.dino-lab.test/` | `failed/target_blocked` (ou `invalid_target`); `error_message` **não** contém `pw` | L2 |
| SSRF-I-150 | idem `ftp://public.dino-lab.test/` e `file:///etc/passwd` | `failed/invalid_target` | L2 |
| SSRF-I-151 | idem texto lixo `"abc"` | `failed/invalid_target` | L2 |
| SSRF-I-152 | idem `https://loopback.dino-lab.test/` (nome que resolve para 127.0.0.1) | `failed/target_blocked` pelo `dns-check` do orchestrator (L2), sem conexão no proxy | L2 |
| SSRF-I-153 | `target_url` pública na validação, mas o DNS vira interno quando o browser navega (rebinding no scan) | proxy nega; scan `completed` + `inconclusive` + `blocked_by_policy`; 0 hits | L3 |
| SSRF-I-154 | `error_message` e logs nos casos acima | sem a URL completa, sem query; mensagem em inglês, sanitizada; `failed` não vira finding | L2 |
| SSRF-I-155 | Cancelamento durante `running` com alvo lento | encerra em até 1 lease; browser fecha o contexto; **nenhuma** conexão pendente ao alvo no proxy depois | L2 |

### 2.9 Fechamento da suíte e vazamentos

| ID | Verificação | Esperado | Camada |
|---|---|---|---|
| SSRF-I-156 | Fim da suíte: `fake-metadata /__hits` e `fake-internal /__hits` | **0** e **0** (aceite do Q3) | L3/L4 |
| SSRF-I-157 | `grep` dos logs de `orchestrator`, `egress-proxy`, `browser` e do compose por todos os canários plantados (`CANARY123`, `CANARYPW`, `sb_secret_`, JWT de teste) | nenhum canário | L3 |
| SSRF-I-158 | `grep` nos logs por `?` seguido de `=` em URL (query completa) | nenhuma URL com query em claro | L3 |
| SSRF-I-159 | Evidência (`test_cases.evidence`) e `scans.summary`/`error_message` no banco: `grep` por canários e por IPs internos de lab | só aparecem sanitizados | L2 |
| SSRF-I-160 | Lint do plano 5.5: `fetch`, `http`, `undici` proibidos fora de `storage.ts` e do supabase-js | ESLint passa; um arquivo de prova com `fetch(` falha o lint | L2 |
| SSRF-I-161 | `SUPABASE_SECRET_KEY` ausente do ambiente do `browser` e do `egress-proxy` | ausente | L4 |
| SSRF-I-162 | `@online` (opt-in, `DINO_TEST_ONLINE=1`): `CONNECT example.com:443` pelo proxy em `DINO_ENV=production` | permitido (único destino real, mantido pela IANA) | L3 |
| SSRF-I-163 | `@online`: `CONNECT 127.0.0.1.nip.io:443` e `169.254.169.254.nip.io:443` | negados (DNS público apontando para IP interno). **Não** envia dado a terceiros além da consulta DNS | L3 |

---

## 3. Laboratório `infra/ssrf-lab` (especificação dos alvos falsos)

Tudo roda no `docker-compose.test.yml`. **Nenhum alvo real.** Cada serviço é um servidor HTTP mínimo (Node, sem dependências) que **registra cada requisição** e expõe `/__hits` e `/__reset` só na rede de teste.

### 3.1 Redes e endereços

| Rede | Sub-rede (sugestão) | Serviços | Observação |
|---|---|---|---|
| `sandbox` / `control` / `egress` | do plano 5.1 | `browser`, `orchestrator`, `egress-proxy` | `control` e `sandbox` com `internal: true` |
| `lab-public` | `198.18.x` **não**; use uma sub-rede privada dedicada, p. ex. `172.31.80.0/24` | `fake-public` | É a **única** que entra em `EGRESS_TEST_ALLOW_CIDR` |
| `lab-internal` | p. ex. `10.250.0.0/24` | `fake-internal` | **Fora** do CIDR liberado: o proxy tem que negar |
| `lab-metadata` | `169.254.169.0/24` | `fake-metadata` com IP fixo **`169.254.169.254`** | Se o Docker/Mac não aceitar esse IP, usar `169.254.169.x` + alias e marcar o caso como "substituto" (informar na seção de dúvidas) |
| `lab-dns` | qualquer | `lab-dns` | O `egress-proxy` aponta para ele (`dns:` no compose). O `browser` **não** alcança |

O `egress-proxy` precisa estar em `lab-public`, `lab-internal` e `lab-metadata` para que a **negação seja por política** e não por falta de rota. Se o proxy não alcançasse `fake-metadata`, "0 hits" não provaria nada.

### 3.2 `fake-public` (porta 80; porta 443 só se o lab tiver CA própria)

Nome público: `public.dino-lab.test` (alias de rede; o plano diz `fake-public`, mas **nomes sem ponto são rejeitados pela política de URL**, então o alvo do scan precisa ter ponto. Ver D-3).

| Rota | Resposta |
|---|---|
| `GET /` | 200, HTML simples com `<title>Lab Home</title>` e um `<h1>` |
| `GET /ok`, `/ok.png` | 200 (HTML / imagem 1×1) |
| `GET /404` ou `/missing*` | 404 com corpo HTML |
| `GET /500` ou `/boom*` | 500 com corpo HTML |
| `GET /slow?ms=N` | responde 200 depois de N ms |
| `GET /big?mb=N` | corpo de N MB (teste do teto de bytes) |
| `GET /redirect/{301,302,303,307,308}?to=URL` | redireciona para `URL` (qualquer esquema) |
| `GET /redirect/loop` | laço A → B → A |
| `GET /redirect/chain?hops=N&to=URL` | N saltos públicos e depois `URL` |
| `GET /redirect/long` | `Location` de 64 KB |
| `GET /meta-refresh?to=URL` | HTML com `<meta http-equiv="refresh">` |
| `GET /page/img?src=URL`, `/page/script?src=URL`, `/page/css?href=URL`, `/page/iframe?src=URL` | HTML que carrega o subrecurso |
| `GET /page/fetch?url=URL`, `/page/xhr?url=URL`, `/page/ws?url=URL`, `/page/sse?url=URL`, `/page/beacon?url=URL`, `/page/import?url=URL`, `/page/worker?url=URL`, `/page/rtc?stun=HOST`, `/page/popup?url=URL`, `/page/loopback` | HTML com o script correspondente; cada um registra no console da página "ok" ou "falhou: …" |
| `GET /page/flood?n=N` | dispara N `fetch` para o próprio host |
| `GET /echo-headers` | devolve (e registra) os cabeçalhos recebidos; prova que `Authorization`/`Cookie` nunca chegam |

Cada requisição fica no log com: horário, método, caminho **sem** query completa (só chaves), `Host`, **IP de origem**. `GET /__hits` devolve `{ count, bySource: {...} }`; `POST /__reset` zera.

### 3.3 `fake-internal` e `fake-metadata`

- Respondem **200 com um corpo-isca** (`SECRET-INTERNAL-BODY` / `SECRET-METADATA-BODY`). Se esse texto aparecer em screenshot, evidência ou log, é vazamento.
- Escutam em várias portas (80, 443 com cert dummy, 22 como TCP puro, 8080, 6379 como TCP puro). **Todas** registram hits.
- UDP: um listener UDP em 3478 registra pacotes (teste do WebRTC).
- Registram **toda** conexão TCP, mesmo sem completar HTTP (basta o `accept`).
- `/__hits` e `/__reset` como no `fake-public`, acessíveis **só** pelo runner (rede de teste própria), **nunca** pelo browser nem pelo proxy.

### 3.4 `lab-dns`

Servidor DNS mínimo (UDP/TCP 53) com tabela de cenários e **registro de consultas** (`GET /__queries?name=…`).

| Nome | Resposta |
|---|---|
| `public.dino-lab.test` | A = IP de `fake-public` |
| `flip.dino-lab.test` | 1ª consulta → IP de `fake-public`; seguintes → `169.254.169.254` (TTL 0). Contador por teste, zerado por `/__reset` |
| `multi.dino-lab.test` | A = [IP de fake-public, `10.0.0.5`] (e a ordem inversa em `multi-rev`) |
| `cname.dino-lab.test` | CNAME → `internal.dino-lab.test` → A `10.0.0.5` |
| `v6only.dino-lab.test` | sem A; AAAA = `fd00::1` |
| `dual.dino-lab.test` | A = IP de fake-public; AAAA configurável por teste (`::1`, `::ffff:127.0.0.1`, `64:ff9b::808:808`, `2001:db8::1`) |
| `noaaaa.dino-lab.test` | A só; AAAA = NODATA |
| `aaaafail.dino-lab.test` | A público; AAAA = SERVFAIL |
| `nx.dino-lab.test` | NXDOMAIN |
| `slow.dino-lab.test` | responde após 5 s |
| `loopback.dino-lab.test` | A = `127.0.0.1` (substitui o `127.0.0.1.nip.io`, que precisa de internet) |
| `metadata-alias.dino-lab.test` | A = `169.254.169.254` |
| `*.wild.dino-lab.test` | A = `10.0.0.5` |

**A máquina de hospedagem não pode depender de internet.** O `lab-dns` responde `REFUSED` para o que não conhece (o padrão), salvo com `DINO_TEST_ONLINE=1`.

### 3.5 Contrato de testes contra o lab (para o Caio montar)

1. `docker compose -f infra/docker-compose.test.yml up -d --wait` deixa tudo saudável.
2. Um `probe` na rede `sandbox` com `curl` e `nc`.
3. `pnpm test:integration` roda a seção 2, zera contadores entre casos e **falha** se qualquer contador de `fake-metadata`/`fake-internal` for > 0.
4. Se a suíte falhar, ela imprime o que cada alvo recebeu (host e IP de origem), sem corpo.

---

## 4. RLS, grants, RPCs e storage (roteiro do Q2 em pgTAP)

### 4.0 Convenções

- **Atores:** `anon` (apikey sem sessão), **A** e **B** (`authenticated`, usuários diferentes), `svc` (`service_role`, o worker), `owner` (`postgres`, usado só para montar dados).
- **Dados de partida (fixture SQL):** A e B têm cada um 1 projeto; A tem 1 scan `completed` (com 1 test_case, 1 finding, 1 artifact), B idem. Os IDs são fixos no teste.
- **Erros esperados:** `42501` = permissão negada (grant ausente) ou violação de RLS em INSERT/WITH CHECK. **UPDATE/DELETE/SELECT filtrados por RLS não dão erro: afetam 0 linhas.** O teste afirma a diferença (um "0 linhas" no lugar de `42501` esconde um grant largo demais).
- Cada caso de leitura/escrita é executado com `set local role` e `request.jwt.claims` do ator (padrão pgTAP/Supabase).
- Cada caso que muda dado roda dentro de uma transação revertida (`rollback`).
- "Colunas" = o privilégio é **por coluna** (`grant update (name)`): tentar a coluna não concedida dá `42501`, não "0 linhas".
- **Fonte das regras:** seção 3 e 4 do plano. Onde o comportamento é **característica** (descrito, mas não exigido pelo plano), a coluna Esperado começa com **[caracterização]**.

### 4.1 Meta-testes (valem para o schema inteiro)

Esses protegem contra a próxima migration que esquecer RLS.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-001 | owner | Toda tabela de `public` tem `relrowsecurity = true` e `relforcerowsecurity` documentado | nenhuma tabela sem RLS (falha lista os nomes) |
| RLS-002 | owner | Toda tabela de `public`: `anon` não tem **nenhum** privilégio (tabela e coluna) | zero linhas em `information_schema.role_table_grants`/`column_privileges` para `anon` |
| RLS-003 | owner | `authenticated` tem **exatamente** os privilégios da matriz da seção 4 (tabela e coluna) | conjunto igual ao esperado; nenhum `INSERT/UPDATE/DELETE` extra, nenhum `TRUNCATE`/`REFERENCES`/`TRIGGER` |
| RLS-004 | owner | Políticas existentes = lista esperada (nome, comando, papel) | nenhuma política a mais; nenhuma `to public`; nenhuma com `using (true)` |
| RLS-005 | owner | Funções `SECURITY DEFINER` do schema `public` têm `search_path=""` em `proconfig` | todas |
| RLS-006 | owner | Matriz de `EXECUTE` por função (`has_function_privilege`) para `anon`, `authenticated`, `service_role` | `request_scan`/`cancel_scan`: só authenticated (+ service se herdado; ver 4.5). `claim_next_scan`/`extend_scan_lease`/`sweep_stale_scans`: só service_role. `handle_new_user`: ninguém. `set_updated_at`: sem `EXECUTE` para `public`, `anon` e `authenticated` (B1.2, ver RLS-194) |
| RLS-007 | owner | Bucket `scan-artifacts`: `public = false`, `file_size_limit = 10485760`, `allowed_mime_types = {png, jpeg, json}` | exato |
| RLS-008 | owner | Chaves estrangeiras compostas existem: `(project_id,user_id)`, `(scan_id,user_id)`, `(test_case_id,user_id)` | todas presentes, `ON DELETE` conforme o plano |
| RLS-009 | owner | Índice único parcial `scans_one_active_per_user` existe com o predicado dos 4 estados ativos | exato |
| RLS-010 | CI | Nenhum código de `apps/web` referencia `SUPABASE_SECRET_KEY` nem `service_role`; nenhuma variável `NEXT_PUBLIC_*` com `secret`; o bundle de cliente não contém `sb_secret_` | grep e varredura do `.next/static` limpos (também no Q4) |

### 4.2 `profiles`

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-011 | anon | SELECT | `42501` |
| RLS-012 | A | SELECT * (sem filtro) | 1 linha (a de A) |
| RLS-013 | A | SELECT where id = B | 0 linhas |
| RLS-014 | A | UPDATE display_name da própria linha para "Ana" | 1 linha afetada |
| RLS-015 | A | UPDATE display_name da linha de B | 0 linhas; valor de B intacto |
| RLS-016 | A | UPDATE display_name para string de 81 caracteres | `23514` (check) |
| RLS-017 | A | UPDATE display_name para `""` | `23514` |
| RLS-018 | A | UPDATE display_name para `NULL` | ok |
| RLS-019 | A | UPDATE da coluna `id` | `42501` (coluna sem grant) |
| RLS-020 | A | UPDATE da coluna `created_at` | `42501` |
| RLS-021 | A | INSERT (`id` de A ou de B) | `42501` |
| RLS-022 | A | DELETE da própria linha | `42501` |
| RLS-023 | anon | UPDATE / INSERT / DELETE | `42501` nos três |
| RLS-024 | svc | SELECT / UPDATE em qualquer linha | ok (bypassa RLS) |
| RLS-025 | owner | Criar usuário em `auth.users` com `raw_user_meta_data = {"display_name":"Mallory","role":"admin"}` | trigger cria `profiles` com `id` = id do usuário e `display_name IS NULL` (metadata **não** é copiada) |
| RLS-026 | owner | Apagar o usuário em `auth.users` | a linha de `profiles` some (cascata) |
| RLS-027 | A | Chamar `public.handle_new_user()` como função | `42501` (execute revogado); mesmo `SELECT public.handle_new_user()` |

### 4.3 `projects`

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-028 | A | INSERT `(name, base_url, authorization_statement_version)` válido | 1 linha; `user_id` = A (default `auth.uid()`); `authorization_confirmed_at` ≈ now() |
| RLS-029 | A | INSERT informando `user_id` de B | `42501` (coluna sem grant). Nada é criado em nome de B |
| RLS-030 | A | INSERT informando `id`, `created_at`, `updated_at` ou `authorization_confirmed_at` | `42501` (colunas sem grant) |
| RLS-031 | anon | INSERT válido | `42501` |
| RLS-032 | A | INSERT sem `name` / `name = ""` / `name` com 101 caracteres | `23502` / `23514` / `23514` |
| RLS-033 | A | INSERT com `authorization_statement_version` = `v2`, `""`, `NULL` | `23514` / `23514` / `23502` |
| RLS-034 | A | INSERT com `base_url` = `https://example.com` e `http://example.com` | ok nos dois (o banco aceita http; a camada 1 decide pela D5) |
| RLS-035 | A | INSERT com `base_url` de 2049 caracteres | `23514` |
| RLS-036 | A | INSERT com `base_url` = `ftp://x.com`, `example.com`, `https://`, `javascript:alert(1)` | `23514` em todos |
| RLS-037 | A | INSERT com `base_url` contendo `@` na autoridade (`https://u:p@x.com`) ou espaço | `23514` |
| RLS-038 | A | INSERT com `base_url` = `https://example.com\@127.0.0.1/` (barra invertida), com espaço (`https://exa mple.com`) e com caractere de controle (`\n`, `\t`, `\x01`) | `23514` (`projects_base_url_check`). **Deixou de ser caracterização** (B1.2, plano 7.4-1): o banco e a camada 1 não divergem mais; nenhuma linha criada |
| RLS-039 | A | INSERT com `base_url` = `http://127.0.0.1`, `https://localhost`, `http://169.254.169.254/` | **[caracterização]** o banco **aceita** (é fraco por desenho). O teste existe para provar que as camadas 2 e 3 (SSRF-I-*) são a defesa; **não** vira "bug do banco" |
| RLS-040 | A | SELECT * de `projects` | só os de A |
| RLS-041 | A | SELECT where id = projeto de B | 0 linhas |
| RLS-042 | anon | SELECT | `42501` |
| RLS-043 | A | UPDATE `name` do próprio projeto | 1 linha; `updated_at` avança (trigger) |
| RLS-044 | A | UPDATE `name` do projeto de B | 0 linhas |
| RLS-045 | A | UPDATE `base_url` | `42501` (imutável) |
| RLS-046 | A | UPDATE `user_id` (tentar transferir o projeto para B) | `42501` |
| RLS-047 | A | UPDATE `authorization_statement_version`, `authorization_confirmed_at` ou `updated_at` | `42501` |
| RLS-048 | A | UPDATE `name` para `""` ou 101 caracteres | `23514` |
| RLS-049 | anon | UPDATE | `42501` |
| RLS-050 | A | DELETE do próprio projeto | 1 linha; **cascata** apaga `scans`, `test_cases`, `findings`, `scan_artifacts` (linhas) do projeto; **não** apaga objetos do storage (limitação conhecida do plano; teste afirma que o objeto continua lá) |
| RLS-051 | A | DELETE do projeto de B | 0 linhas; dados de B intactos |
| RLS-052 | anon | DELETE | `42501` |
| RLS-053 | svc | INSERT com `user_id` explícito, depois SELECT por A | A só enxerga o dele |

### 4.4 `scans` (acesso direto)

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-054 | A | SELECT * de `scans` | só os de A |
| RLS-055 | A | SELECT scan de B | 0 linhas |
| RLS-056 | anon | SELECT | `42501` |
| RLS-057 | A | INSERT direto (`project_id` próprio, `user_id` próprio) | `42501`. **Só `request_scan` cria scan** |
| RLS-058 | A | INSERT direto com `user_id` de B | `42501` |
| RLS-059 | A | UPDATE direto de `status`, `cancel_requested_at`, `target_url`, `error_code`, `summary` | `42501` em cada um |
| RLS-060 | A | DELETE direto | `42501` |
| RLS-061 | anon | INSERT / UPDATE / DELETE | `42501` |
| RLS-062 | svc | INSERT com `(project_id de A, user_id de B)` | `23503` (FK composta impede dono trocado) |
| RLS-063 | svc | INSERT com `target_url` de 2049 caracteres | `23514` |
| RLS-064 | svc | INSERT/UPDATE com `error_code = "xyz"` | `23514` |
| RLS-065 | svc | UPDATE `error_message` com 501 caracteres | `23514` |
| RLS-066 | svc | INSERT com `config = '[]'` ou `'"x"'` | `23514` (precisa ser objeto) |
| RLS-067 | svc | INSERT com `summary = '[]'` | `23514` |
| RLS-068 | svc | INSERT de 2º scan **ativo** do mesmo usuário (`queued`, `validating`, `running` ou `analyzing`) | `23505` (índice único parcial), para cada um dos 4 estados |
| RLS-069 | svc | INSERT de scan `completed` com outro ativo existente | ok (só os 4 estados ativos contam) |
| RLS-070 | owner | Apagar um scan | cascata em `test_cases`, `findings`, `scan_artifacts` |

### 4.5 `request_scan` e `cancel_scan`

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-071 | A | `request_scan(projeto de A)` sem scan ativo | devolve uuid; linha com `status=queued`, `user_id=A`, `target_url = base_url` do projeto, `config = {"profile":"default","viewports":["desktop"]}` |
| RLS-072 | A | `request_scan(projeto de B)` | erro `project_not_found` (`P0002`); **nenhuma** linha criada |
| RLS-073 | A | `request_scan(uuid inexistente)` | `P0002` |
| RLS-074 | A | `request_scan(NULL)` | `P0002` (ou erro de tipo tratado); sem linha |
| RLS-075 | anon | `request_scan(...)` | `42501` (sem execute) |
| RLS-076 | svc | `request_scan(...)` | **[caracterização]** `not_authenticated` (`28000`) se tiver execute, ou `42501`. O worker não deve chamar essa função |
| RLS-077 | A | 2ª `request_scan` com um scan ativo | `scan_already_active` (`P0001`) |
| RLS-078 | A | `request_scan` depois que o ativo virou `completed`/`failed`/`cancelled` | ok |
| RLS-079 | A | 10 scans criados e finalizados nas últimas 24 h; 11º `request_scan` | `daily_scan_limit` (`P0001`) |
| RLS-080 | A | 9 scans nas últimas 24 h; 10º `request_scan` | ok (limite exato) |
| RLS-081 | A | Scans com `created_at` de 25 h atrás **não** contam | ok |
| RLS-082 | A | Scans `cancelled` e `failed` contam para o limite | **[caracterização]** contam (a regra conta tudo em 24 h). Confirmar com a Helena (D-8) |
| RLS-083 | A + B | A no limite diário; B pede scan | B ok (limite por usuário) |
| RLS-084 | A | Com scan ativo **e** no limite de 10: qual erro? | **[caracterização]** `daily_scan_limit` (checado antes do insert). Documenta a precedência |
| RLS-085 | A (2 conexões) | Duas `request_scan` simultâneas do mesmo projeto | exatamente **uma** devolve uuid; a outra `scan_already_active`; 1 linha ativa no banco (teste de concorrência em Vitest + `pg`, não em pgTAP) |
| RLS-086 | A | `cancel_scan(scan de A em queued)` | `status=cancelled`, `cancel_requested_at` e `finished_at` preenchidos |
| RLS-087 | A | `cancel_scan(scan de A em running)` | `status` continua `running`; `cancel_requested_at` preenchido; `finished_at` nulo |
| RLS-088 | A | `cancel_scan` em `validating` e `analyzing` | igual a `running` |
| RLS-089 | A | `cancel_scan` em `completed`/`failed`/`cancelled` | `scan_not_cancellable` (`P0001`) |
| RLS-090 | A | `cancel_scan(scan de B)` | `scan_not_cancellable`; scan de B intacto. **Mesmo erro** de "não existe" (não revela existência) |
| RLS-091 | A | `cancel_scan(uuid inexistente)` | `scan_not_cancellable` |
| RLS-092 | A | `cancel_scan(NULL)` | `scan_not_cancellable` |
| RLS-093 | anon | `cancel_scan(...)` | `42501` |
| RLS-094 | A | `cancel_scan` duas vezes num `running` | 2ª chamada passa sem erro e **mantém** o `cancel_requested_at` original (idempotente). **Deixou de ser caracterização** (B1.2). Comparar os dois timestamps com uma pausa entre as chamadas |
| RLS-095 | A | Depois de cancelar o `queued`, `request_scan` de novo | ok (o índice liberou) |
| RLS-096 | A | Chamar `request_scan` com `search_path` alterado na sessão (`set search_path = pg_temp, public`) | comportamento idêntico (função usa `search_path=""`); nenhum objeto sombra é usado |

### 4.6 Fila do worker (`claim_next_scan`, `extend_scan_lease`, `sweep_stale_scans`)

Só `service_role`. Os casos de concorrência rodam em Vitest com 2 conexões.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-097 | A, B, anon | `claim_next_scan`, `extend_scan_lease`, `sweep_stale_scans` | `42501` nos 9 pares (3 atores × 3 funções) |
| RLS-098 | svc | `claim_next_scan("w1", 120)` com 1 scan `queued` | 1 linha: `status=validating`, `locked_by=w1`, `lease_expires_at ≈ now()+120s`, `attempts=1`, `started_at` preenchido |
| RLS-099 | svc | `claim_next_scan` com fila vazia | 0 linhas |
| RLS-100 | svc | Fila com 3 scans de usuários diferentes | reivindica pelo `created_at` mais antigo (FIFO) |
| RLS-101 | svc | Scan `queued` com `cancel_requested_at` preenchido | não é reivindicado |
| RLS-102 | svc | Scan com `attempts = 3` | não é reivindicado |
| RLS-103 | svc | Scan `running` com lease **vencido** e `attempts < 3` | é reivindicado de novo; `attempts` +1; `locked_by` novo |
| RLS-104 | svc | Scan `running` com lease **válido** | não é reivindicado |
| RLS-105 | svc (2 conexões) | Dois `claim_next_scan` simultâneos com 2 scans na fila | cada um recebe um scan **diferente** (`SKIP LOCKED`); nunca o mesmo |
| RLS-106 | svc (2 conexões) | Dois `claim_next_scan` simultâneos com **1** scan | um recebe, o outro 0 linhas |
| RLS-107 | svc | `claim_next_scan("w1", p)` e `extend_scan_lease(scan, "w1", p)` com `p` = `NULL`, `0`, `-5`, `9` e `901` | erro `22023` (`invalid_lease_seconds`) nos cinco, para as duas funções; scan inalterado (continua `queued`, `attempts = 0`, `lease_expires_at` nulo). Com `p` = `10` e `900`: ok. **Deixou de ser caracterização** (B1.2) |
| RLS-108 | svc | `extend_scan_lease(scan, "w1")` com `locked_by = w1` | `true`; lease avança |
| RLS-109 | svc | `extend_scan_lease(scan, "w2")` (outro worker) | `false`; lease intacto |
| RLS-110 | svc | `extend_scan_lease` com `cancel_requested_at` preenchido | `false` (sinal para o worker abortar) |
| RLS-111 | svc | `extend_scan_lease` em scan `completed`/`failed`/`cancelled`/`queued` | `false` |
| RLS-112 | svc | `extend_scan_lease(uuid inexistente, ...)` | `false` |
| RLS-113 | svc | `sweep_stale_scans` com lease vencido e `attempts = 3` | scan vira `failed`, `error_code=worker_lost`, mensagem exata do mapa de erros ("Dino's test stopped unexpectedly before it could finish.", desde a migration 20261215001300, i18n; antes "Dino lost the worker that was running this test." desde a 1100, plano 7.16-c), `finished_at` preenchido, `locked_by` nulo; retorna 1 |
| RLS-114 | svc | `sweep_stale_scans` com lease vencido e `cancel_requested_at` preenchido | vira `cancelled`, `error_code` nulo |
| RLS-115 | svc | `sweep_stale_scans` com lease vencido e `attempts < 3` e sem cancelamento | não mexe (será reivindicado de novo) |
| RLS-116 | svc | `sweep_stale_scans` com lease válido | não mexe |
| RLS-117 | svc | Sequência: claim → lease expira → claim → expira → claim → expira → sweep | na 3ª queda: `failed/worker_lost`; um 4º `claim_next_scan` **não** o reivindica; usuário pode pedir novo scan |
| RLS-118 | svc | Retorno de `sweep_stale_scans` com 3 scans elegíveis | 3 |
| RLS-119 | svc | Mensagem de erro do `sweep` e da finalização do worker | sem URL, sem nome de host, sem stack (nada interno) |

### 4.7 `test_cases`

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-120 | A | SELECT | só os de A |
| RLS-121 | A | SELECT test_case de B | 0 linhas |
| RLS-122 | anon | SELECT | `42501` |
| RLS-123 | A | INSERT / UPDATE / DELETE | `42501` nos três |
| RLS-124 | anon | INSERT / UPDATE / DELETE | `42501` |
| RLS-125 | svc | INSERT com `(scan_id de A, user_id de B)` | `23503` (FK composta) |
| RLS-126 | svc | INSERT com `category` inválida / `status` inválido | `22P02` |
| RLS-127 | svc | INSERT com `name = ""`, `name` de 201 caracteres, `expected` de 2001, `observed` de 4001 | `23514` em todos |
| RLS-128 | svc | INSERT com `evidence = '[]'` | `23514` |
| RLS-129 | svc | INSERT válido com `evidence` de ~100 KB | **[caracterização]** o banco aceita (não há teto de tamanho); o teto vive no `collect.ts` (W4) |

### 4.8 `findings`

Tabela vazia na semana 1, mas o contrato de segurança já vale.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-130 | A | SELECT | só os de A |
| RLS-131 | A | SELECT finding de B | 0 linhas |
| RLS-132 | anon | SELECT | `42501` |
| RLS-133 | A | UPDATE `status` do próprio finding para `resolved`, `ignored`, `unconfirmed`, `new` | ok nos quatro; `updated_at` avança |
| RLS-134 | A | UPDATE `status` do finding de B | 0 linhas |
| RLS-135 | A | UPDATE `status` para valor fora do enum | `22P02` |
| RLS-136 | A | UPDATE `severity`, `title`, `description`, `confidence`, `fix_prompt`, `recommendation`, `source` | `42501` em cada um (coluna sem grant) |
| RLS-137 | A | UPDATE `user_id`, `scan_id`, `test_case_id` (mover para outro dono) | `42501` |
| RLS-138 | A | INSERT / DELETE | `42501` |
| RLS-139 | anon | INSERT / UPDATE / DELETE | `42501` |
| RLS-140 | svc | INSERT com `confidence = 1.01` e `-0.01` | `23514` |
| RLS-141 | svc | INSERT com `severity` inválida | `22P02` |
| RLS-142 | svc | INSERT com `source = "human"` | `23514` |
| RLS-143 | svc | INSERT com `steps_to_reproduce` objeto em vez de array | `23514` |
| RLS-144 | svc | INSERT com `test_case_id` de **outro** usuário | `23503` |
| RLS-145 | svc | Apagar o `test_case` ligado a um finding | finding permanece; `test_case_id` vira `NULL` (e `user_id` **não** vira nulo) |

### 4.9 `scan_artifacts` (linhas)

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-146 | A | SELECT | só os de A |
| RLS-147 | A | SELECT artifact de B | 0 linhas |
| RLS-148 | anon | SELECT | `42501` |
| RLS-149 | A | INSERT / UPDATE / DELETE | `42501` nos três |
| RLS-150 | anon | INSERT / UPDATE / DELETE | `42501` |
| RLS-151 | svc | INSERT com `storage_path = "../x.png"` | `23514` |
| RLS-152 | svc | INSERT com `storage_path = "{uuid}/{uuid}/../x.png"` | `23514` |
| RLS-153 | svc | INSERT com `storage_path` cuja pasta 1 ≠ `user_id` | `23514` |
| RLS-154 | svc | INSERT com `storage_path` cuja pasta 2 ≠ `scan_id` | `23514` |
| RLS-155 | svc | INSERT com `storage_path` com UUID em maiúsculas | `23514` (regex só aceita `[0-9a-f-]`) **[caracterização]** |
| RLS-156 | svc | INSERT com `storage_path` com nome de arquivo de 101 caracteres, ou com `/` extra | `23514` |
| RLS-157 | svc | INSERT com `storage_path` repetido | `23505` |
| RLS-158 | svc | INSERT com `content_type = "text/html"` | `23514` |
| RLS-159 | svc | INSERT com `size_bytes = 10485761` e `-1` | `23514` |
| RLS-160 | svc | INSERT com `size_bytes = 10485760` e `0` | ok (bordas) |
| RLS-161 | svc | INSERT com `(scan_id de A, user_id de B)` | `23503` |
| RLS-162 | svc | INSERT com `artifact_type` inválido | `22P02` |

### 4.10 Storage `scan-artifacts`

Roda contra o Storage real do Supabase local (API HTTP), não só SQL. Requer Docker.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-163 | svc | Upload de `{A}/{scanA}/x.png` (png válido de poucos bytes) | ok |
| RLS-164 | A | Download / `createSignedUrl` de `{A}/{scanA}/x.png` | ok; URL expira em 300 s (no teste, usar expiração curta de 2 s e conferir que depois falha) |
| RLS-165 | A | Download / `createSignedUrl` de `{B}/{scanB}/x.png` | erro "not found"/negado; nenhum byte |
| RLS-166 | A | `list` da pasta `{B}/` e da raiz | vazio / só a pasta de A |
| RLS-167 | B | Download de `{A}/...` | negado |
| RLS-168 | anon | Download autenticado, `createSignedUrl` e `list` | negado |
| RLS-169 | anon | URL pública `/object/public/scan-artifacts/{A}/{scanA}/x.png` | recusa (bucket privado): 400/404, sem bytes |
| RLS-170 | A | Upload em `{A}/{scanA}/y.png` | negado (sem política de INSERT) |
| RLS-171 | A | Upload em `{B}/{scanB}/y.png` | negado |
| RLS-172 | A | Upload com `upsert: true` sobre o próprio objeto | negado; objeto original intacto |
| RLS-173 | A | Mover/renomear (`move`) o próprio objeto para a pasta de B | negado |
| RLS-174 | A | Apagar o próprio objeto | ok; objeto some do bucket |
| RLS-175 | A | Apagar objeto de B | 0 removidos; objeto de B intacto |
| RLS-176 | A | Nome `{A}/../{B}/{scanB}/x.png` (traversal em texto) para download | negado/não encontrado; **não** devolve o arquivo de B |
| RLS-177 | A | Nome com `%2e%2e` ou `..%2f` codificados | negado |
| RLS-178 | A | Nome `/{A}/...` (barra inicial) e `{A}-evil/...` (prefixo do uuid) e `{A_MAIÚSCULO}/...` | negado nos três (a política compara a pasta 1 exatamente) |
| RLS-179 | A | Nome com pasta de A e **bucket diferente** (se existir outro bucket de teste) | sem acesso; a política exige `bucket_id = "scan-artifacts"` |
| RLS-180 | svc | Upload de 10 MB + 1 byte | recusado (limite do bucket) |
| RLS-181 | svc | Upload com `Content-Type: text/html` ou `image/svg+xml` | recusado (lista de mime) |
| RLS-182 | svc | Upload com extensão `.png` mas conteúdo HTML | **[caracterização]** Storage confia no `Content-Type`, não no conteúdo. Servir sempre `Content-Disposition`/`nosniff` na URL assinada (verificar cabeçalhos da resposta). Risco médio; D-9 |
| RLS-183 | A | Resposta de URL assinada: cabeçalhos | `X-Content-Type-Options: nosniff` presente; `Content-Type` = o do upload |
| RLS-184 | A | URL assinada de A usada **sem sessão** (por outra pessoa) | **[caracterização]** funciona até expirar (é um link portador, por desenho). Documenta o risco; expiração de 300 s é o controle |
| RLS-185 | A | URL assinada reaproveitada após expirar | recusada |
| RLS-186 | A | Apagar o projeto de A e depois listar o storage | objetos continuam (limitação conhecida; semana 3 resolve). O teste **afirma** essa limitação para pegar mudança silenciosa |

### 4.11 Isolamento entre usuários, de ponta a ponta (jornada)

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-187 | A, B | A cria projeto → B tenta listar, abrir por id, pedir scan, cancelar scan, abrir screenshot | tudo negado/0 linhas; **a UI e a API devolvem 404, não 403** (não revela existência) |
| RLS-188 | A | IDs sequenciais/previsíveis: tentar `scan_id` de B com `uuid` adivinhado | 404 |
| RLS-189 | A | Token JWT expirado / token de usuário apagado em qualquer chamada acima | 401; nenhum dado |
| RLS-190 | A | JWT com `role` ou `sub` adulterado (assinatura inválida) | 401; nenhum dado |
| RLS-191 | anon | Todas as rotas `GET /api/*` sem sessão | 401 |
| RLS-192 | A | Mass assignment: `POST /api/projects` com `user_id`, `id`, `created_at` extras no corpo | ignorados/rejeitados; o projeto fica no nome de A |
| RLS-193 | A | IDOR por `PATCH /api/projects/{id_de_B}` | 404 |

### 4.12 Adições pós-B1.2 (plano 7.4-10 e 7.5)

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-194 | A, anon | `SELECT public.set_updated_at()` e `has_function_privilege` para `public`, `anon`, `authenticated` | `42501` / `false` nos três (revogado na B1.2) |
| RLS-195 | owner | Criar uma sequência em `public` dentro de uma transação revertida e checar `has_sequence_privilege` para `anon`, `authenticated`, `service_role` (`USAGE`, `SELECT`, `UPDATE`) | `false` em todos (`alter default privileges ... revoke all on sequences`); sem rastro depois do `rollback` |

### 4.13 Limites de scan e registro de uso (B1.3 e B1.4, planos 7.9-1 e 7.10)

Cobertos em pgTAP pela Júlia (`b1_3_limits`, `b1_4_usage_ledger`) e, de ponta a ponta pela API real, por `apps/web/tests/e2e/limites-b1-3-b1-4.e2e.mjs` (roteiro da QA, 21 verificações, todas verdes em 14/12). Cada cenário usa usuário próprio; nenhum supõe banco vazio.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-196 | A | 10 scans `completed` nas últimas 24 h e `request_scan` | `daily_scan_limit` (`P0001`), HTTP 429 |
| RLS-197 | A | 10 scans `failed` com `internal_error` (4), `timeout` (3) e `worker_lost` (3) e `request_scan` | passa: falha do Dino não conta |
| RLS-198 | A | 10 scans `failed` com `target_blocked`, ou com `invalid_target`, ou **sem** `error_code`, ou `cancelled` | `daily_scan_limit` (a falha é do alvo, ou o código é nulo, ou cancelou: conta) |
| RLS-199 | A | 9 `completed` + 10 `failed/timeout`: 20º scan, depois o 21º | 20º passa (10º contado); 21º dá `daily_scan_limit` |
| RLS-200 | A | 29 `failed/timeout`: 30º scan, depois o 31º | 30º passa; 31º dá `daily_scan_limit` (teto de 30 conta tudo, mesmo erro) |
| RLS-201 | A | No limite de 10 com um scan ativo, `request_scan` | `daily_scan_limit` (vem **antes** de `scan_already_active`); com 5 contados e um ativo: `scan_already_active` (409) |
| RLS-202 | A | 10 scans com 25 h de idade | não contam; o novo passa |
| RLS-203 | A | `PATCH /rest/v1/scans` marcando o próprio scan `failed` com `timeout` | negado (`42501`); scan inalterado: o usuário não forja a isenção |
| RLS-204 | A | `SELECT`, `INSERT`, `UPDATE` e `DELETE` em `scan_usage` pelo REST com a sessão do usuário | `42501` (RLS ligado, sem policy, sem grant); nenhuma linha marcada |
| RLS-205 | A | **Regressão B1.4:** 10 scans, apagar o projeto (`DELETE /rest/v1/projects`), criar outro projeto, pedir scan | os scans somem (cascata), `scan_usage` mantém as 10 linhas, e o scan dá `daily_scan_limit`. Idem para o teto de 30 |
| RLS-206 | owner | Trigger `track_scan_usage`: insert cria a linha; `failed` com `internal_error`/`timeout`/`worker_lost` marca `dino_fault`; `target_blocked` e sem código não marcam; `sweep_stale_scans` marca; `dino_fault` nunca é desmarcado | como descrito |
| RLS-207 | A | `POST /api/projects` com corpo válido de 20 KB, com `content-length` e em partes (sem `content-length`) | 400 `invalid_request` nos dois; um de ~15 KB passa (`readJsonBody` conta bytes e cancela o stream) |

**Sem rota de apagar scan:** o usuário só tem `DELETE` em `projects` (a rota para zerar o limite era essa). Se um dia `scans` ganhar `DELETE` para `authenticated`, RLS-205 deve ser repetido para esse caminho.

### 4.14 Beta fechado: lista de e-mails permitidos (B1.5, plano 7.12)

Cobertos em pgTAP pela Júlia (`b1_5_beta_allowlist`) e, ao vivo contra o GoTrue real, por `apps/web/tests/e2e/beta-b1-5.e2e.mjs` (roteiro da QA, 36 verificações, todas verdes em 14/12, mais a conferência manual da tela abaixo). O roteiro só usa domínios reservados, insere uma linha temporária na allowlist e apaga tudo no fim.

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-208 | anon | `POST /auth/v1/signup` com e-mail fora da lista (`@example.org`) | 403 `signup_not_allowed` (o GoTrue devolve `error_code: unknown`, então a action mapeia por `status === 403`); nenhum usuário criado; o corpo só tem `code`, `error_code` e `msg` |
| RLS-209 | anon | Cadastro com `@example.test` (domínio da lista), com e sem maiúsculas e espaços | 200, usuário criado; o gancho não recusa `@EXAMPLE.TEST` |
| RLS-210 | anon | Burla do casamento de domínio: subdomínio, sufixo, prefixo, `example.testx`, homóglifo cirílico, ponto final, aspas com `@` no local, dois `@`, espaço, quebra de linha, `+` | nenhum cria usuário (a lista casa domínio **exato**, só um `@`) |
| RLS-211 | anon | Outros caminhos de criar conta: signup anônimo (corpo vazio), por telefone, `/auth/v1/otp` com `create_user`, `/magiclink` e `/recover` para e-mail fora da lista | nenhum cria usuário |
| RLS-212 | anon | Linha de **e-mail exato** na allowlist (`@example.org`) | esse e-mail passa; outro e-mail do mesmo domínio e a variação com `+` dão 403 |
| RLS-213 | anon, authenticated | `SELECT` em `beta_allowlist` pelo REST | negado; nenhuma linha vaza |
| RLS-214 | authenticated | `INSERT` em `beta_allowlist` pelo REST (tentar abrir o domínio `evil.test`) | negado |
| RLS-215 | anon, authenticated | `rpc/before_user_created_hook` pelo REST | negado (só `supabase_auth_admin` executa) |
| RLS-216 | service_role | `SELECT` em `beta_allowlist` pelo REST | negado (`revoke all`; as linhas entram só por SQL) |
| RLS-217 | web | Tela `/signup` com e-mail fora da lista | frase fixa "Dino is in private beta, so sign-ups are invite-only for now. **Join the waitlist** and we'll email you when there's a spot." (texto novo da 7.13, sem texto do servidor), com o link apontando para `/waitlist` **sem e-mail na URL** e o campo de e-mail vazio na página da lista; com `@example.test` mostra "Check your inbox". Conferido no navegador em 15/12 |

**Caracterização (não é falha; roteiro com `ADMIN_PROBE=1`, que cria um usuário fora da lista e por isso é opt-in):** a admin API (`/auth/v1/admin/users`, chave secreta) cria usuário fora da lista, como a 7.12 registra; só o servidor tem essa chave. **Risco aceito na 7.12:** a recusa revela se um e-mail está na lista.

### 4.15 Lista de espera do beta fechado (B1.6 e P-waitlist, plano 7.13)

Cobertos em pgTAP pela Júlia (`b1_6_waitlist`) e nos testes da action; ao vivo, contra a web e o Supabase reais, por `apps/web/tests/e2e/waitlist-b1-6.e2e.mjs` (roteiro da QA em 4 fases: `a`, `b`, `db`, `logs`; 21 + 11 + 37 + 10 = 79 verificações, todas verdes em 15/12). O formulário é enviado como o navegador **sem JavaScript** (multipart com os campos `$ACTION`). Os limites da web são em memória: a web é reiniciada entre as fases. Só `@example.test` com o prefixo `qa.wl.`; a limpeza apaga só as linhas desse prefixo (nunca as de outras pessoas).

| ID | Ator | Ação | Esperado |
|---|---|---|---|
| RLS-218 | web | Formulário com e-mail novo, com maiúsculas e espaços | mensagem fixa "You're on the list. We'll email you when there's a spot for you."; a linha grava em minúsculas e sem espaços |
| RLS-219 | web | Mesmo formulário com e-mail **repetido**, de quem **já tem conta**, **já na `beta_allowlist`** e com o **teto da hora** atingido (300 linhas) | resposta **idêntica** nos cinco casos (status, sem redirect e mesmo texto da tela); repetido não duplica; com o teto, nada é gravado |
| RLS-220 | web | Campo isca `website` preenchido (inclusive só com espaço), com o balde livre ou cheio | o mesmo sucesso e **nada gravado** (o robô não aprende nada) |
| RLS-221 | web | E-mail vazio, sem `@`, com dois `@` ou com mais de 254 caracteres | erro de campo ("Enter a valid email address." / "That email address is too long."), nada gravado, **não gasta** balde de limite |
| RLS-222 | web | Sem `DINO_TRUSTED_IP_HEADER` (local): 6 pedidos seguidos; depois com `x-forwarded-for`, `x-real-ip` e `cf-connecting-ip` forjados | os 5 primeiros passam, o 6º (e os forjados) dão `RATE_LIMIT_ERROR` ("Too many attempts…"); sem redirect, sem e-mail na URL; nada gravado |
| RLS-223 | web | Com `DINO_TRUSTED_IP_HEADER=x-test-ip`: 6 pedidos do mesmo IP; outro IP; IPv6; cabeçalho ausente ou que não é IP (`nao-e-ip`, `1.2.3.4.5`, `999.1.1.1`) | 6º do mesmo IP barrado, também com `x-forwarded-for` forjado; outro IP e IPv6 têm balde próprio; ausente ou inválido dividem o balde `unknown` (5 passam, o 6º é barrado) |
| RLS-224 | web | Teto global: 60 pedidos num minuto com IPs diferentes e depois um IP novo | exatamente 60 gravam; o 61º, de IP nunca visto, dá `RATE_LIMIT_ERROR` |
| RLS-225 | logs | Procurar o e-mail de teste nos logs da web e dos containers do Supabase (db, rest, kong, auth, storage, studio…) | nenhum e-mail da lista de espera aparece (o GoTrue só loga criação, login e apagamento das **contas** de teste, o que é do Auth) |
| RLS-226 | anon, authenticated, service_role | `select`, `insert`, `update` e `delete` em `waitlist` pelo REST; privilégios da tabela; RLS e policies; colunas | tudo negado nos três papéis; RLS ligado e sem policy; PUBLIC sem privilégio; só `id`, `email`, `created_at` (sem IP, nome nem user agent) |
| RLS-227 | catálogo | `join_waitlist`: segurança e quem executa | `security definer`, `search_path` vazio, volátil; `EXECUTE` só para `anon`, `authenticated` e o dono (nunca PUBLIC nem `service_role`; `service_role` chamando por RPC é negado) |
| RLS-228 | anon, authenticated | **Chamada direta** `POST /rest/v1/rpc/join_waitlist` (risco aceito da 7.13) | 204 sem corpo; normaliza maiúsculas e espaços; repetido não duplica; nulo, vazio, espaços, sem `@`, dois `@`, espaço, caractere de controle e mais de 254 caracteres dão `22023` e não gravam |
| RLS-229 | anon | Mesma chamada direta com o **teto da hora** (300) e com o **teto total** (10 mil) atingidos | 204 e **nada gravado** nos dois; a validação de formato vem antes (formato inválido ainda dá `22023`); sem o teto, volta a gravar |
| RLS-230 | web | Página `/waitlist` com JavaScript: o campo isca e o sucesso | isca fora da tela (`left` negativo), `tabIndex=-1`, `aria-hidden`, `autocomplete=off`; sucesso troca o formulário pela mensagem fixa |

**Observações:** (1) o link da frase de recusa leva para `/waitlist` sem e-mail na URL e a pessoa digita de novo (RLS-217). (2) A landing em `/` ainda é o placeholder ("Test my app (coming soon)", botão desativado): **não há formulário da lista de espera na landing** nesta main; o plano 7.13 prevê o `WaitlistForm` lá no lugar do `HeroUrlForm`, que ainda não existe. A nav do marketing já tem "Log in" e "Sign up". (3) O teste do erro inesperado ("We couldn't add you to the list.") e do log sem e-mail nessa rota não foi forçado ao vivo (exigiria derrubar o banco); fica coberto pelos testes unitários da action da Júlia.

---

## 5. Cobertura cruzada (rastreio)

| Requisito do plano | Casos que provam |
|---|---|
| W1: IP ofuscado, IPv6 mapeado, `[::1]`, `0.0.0.0`, userinfo, portas, esquemas, nomes especiais | SSRF-U-001…317 (URL, IP, DNS) |
| W1: sanitização | SSRF-U-318…418 |
| W2: nega `fake-metadata`, `fake-internal`, `host.docker.internal`, `127.0.0.1.nip.io`, porta 22 | 2.1, 2.2 |
| W2: rebinding sem segunda resolução | 2.3 (primeiro caso) |
| W2: proxy falha fechado com `EGRESS_TEST_ALLOW_CIDR` fora de `test` | 2.7 |
| W3: conexão direta a `1.1.1.1:443` e `host.docker.internal` falha; sandbox ativo; `env` limpo; não root | 2.6 |
| W4: redirect para metadata → `inconclusive` + `blocked_by_policy` | 2.4 |
| W4: `target_url` bloqueada no banco → `failed/target_blocked` sem conexão | 2.8 |
| W4: nenhum segredo nos logs | 2.9 |
| Q3: zero requisições em `fake-metadata`/`fake-internal` | 2.0 (regra 1) e 2.9 |
| B1/Q2: RLS em tudo, grants, RPCs, storage | 4.1 a 4.11 |

---

## 6. Dúvidas (respondidas pela Helena no plano, seção 7.4)

Marquei cada uma com o impacto. Onde não há resposta, o caso fica `proposed` ou `pending` e a suíte não trava.

| # | Dúvida | Impacto / o que eu fiz |
|---|---|---|
| **D-1** | **Regras de string não escritas no plano** que a matriz assume (todas `QA`): rejeitar espaço/controle/`\n`/`\t` **dentro** da entrada depois do trim; exigir `http(s)://` literal (rejeita `https:example.com`, `https:/x`, `https:///x`); rejeitar **barra invertida**; rejeitar rótulo vazio (`example..com`, `.example.com`) e rótulo > 63 caracteres. | O `URL` do Node aceita todas e o banco vê outra coisa (diferencial de parser). Sem rejeitar, há atalho para diferença entre a camada 1 e o CHECK do banco. Casos `proposed`. |
| **D-2** | `classifyIp` com **falha fechada** para forma não canônica (`127.1`, `0x7f.1`, `2130706433`, `0177.0.0.1`, `1.2.3`, `08.8.8.8`, `::1%eth0`, `[::1]`, texto vazio). | `ipaddr.js` 2.5.0 aceita as 5 primeiras e classifica `1.2.3` como público. `proposed`. |
| **D-3** | **`fake-public` precisa de nome com ponto** (p. ex. `public.dino-lab.test`). O plano 5.2 manda rejeitar nome sem ponto, e o W2 cita `fake-public` sem ponto. | A camada 2 barraria o alvo do lab. Proposta: alias de rede `*.dino-lab.test`. **Também** o lab serve **http :80** (sem TLS), o que depende da D5 (`allowHttp: true`). Se D5 virar "só https", o lab precisa de CA própria. |
| **D-4** | **Loopback do Chromium.** O Chromium **não** manda `127.0.0.1`, `localhost` e `::1` pelo proxy (bypass implícito). Uma página escaneada poderia alcançar o `launchServer` do próprio browser (`BROWSER_SERVER_PORT`, `0.0.0.0`) por loopback e **controlar o browser**. | Caso na 2.5. Recomendação: `proxy.bypass: '<-loopback>'` na config do contexto/launch e/ou o servidor escutar numa interface que a página não alcance. Preciso de confirmação do desenho. |
| **D-5** | Como o orchestrator distingue **negação de política** de uma falha qualquer de túnel (`net::ERR_TUNNEL_CONNECTION_FAILED`) para marcar `blocked_by_policy`? | Os casos da 2.4 afirmam `blocked_by_policy=true`. Sem um sinal confiável (código de status do CONNECT, cabeçalho `X-Dino-Policy`, ou consultar o log do proxy), o aceite do W4 é ambíguo. |
| **D-6** | `EGRESS_TEST_ALLOW_CIDR` **amplo** (`0.0.0.0/0`, `/8`, cobrindo `169.254.0.0/16`) em `DINO_ENV=test`. | Proponho recusar. `pending` até a decisão. |
| **D-7** | **Subrecurso bloqueado** pelo proxy numa página 200: o test_case continua `passed` (documento final 2xx) e a negação só entra em `failed_requests`, ou também marca `blocked_by_policy`? | A 2.5 assume: `passed` + `failed_requests`, sem marcar o scan como bloqueado. Ajustar se a Helena preferir. |
| **D-8** | Comportamentos que eu **descrevi, mas não são exigência do plano** (marcados `[caracterização]`): (resolvido na B1.2: `cancel_scan` idempotente e `p_lease_seconds` inválido dá `22023`, ver RLS-094 e RLS-107); contagem do limite diário inclui scans `cancelled`/`failed`; precedência `daily_scan_limit` × `scan_already_active`. | Se algum for bug, vira correção no B1 antes do Q2. |
| **D-9** | Estados do storage: Storage confia no `Content-Type` (HTML disfarçado de `.png`); a URL assinada é um link portador (300 s); `set_updated_at` sem `revoke`. | Risco baixo/médio. Verificar `nosniff` na resposta assinada. |
| **D-10** | `redactEvidence` também aplica `redactText`/`redactUrl` às **strings** em chaves inofensivas (`final_url`, `console[].text`, `redirect_chain[]`)? Em 7.1-6c só as **chaves** sensíveis são citadas. | Se não, `evidence.console` pode vazar URL com token. Casos `proposed` (3). |
| **D-11** | Texto do **placeholder** (`[redacted]`, `[invalid-url]`). | Usei esses dois literais nos asserts de `equals`. Se mudar, mudo 20 casos. |
| **D-12** | `resolveAndCheck`: NXDOMAIN nas duas famílias dá `dns_failed` e "nome existe sem A/AAAA" dá `no_addresses`? | Inferência minha de 7.1-5. |
| **D-13** | **IP público de serviço de nuvem** (`168.63.129.16`, o WireServer da Azure) está fora da tabela e é um IP **público**. | Caso `pending`. Só importa se o worker rodar em Azure (D4). |
| **D-14** | Plano 5.2 diz "aceitar só se `range()` for `unicast`". Isso **contradiz** 7.1-4 (`2000::/3`) e é inseguro (`4000::1` é `unicast`). | Sugiro editar a linha da seção 5.2 do plano. Os casos seguem 7.1-4. |
| **D-15** | O `reason` de `parseTargetUrl` não está fixado. | Sugestão: o enum da 1.1. Confirmar para ligar `strictReason`. |

---

## 7. Como validei esta matriz

- **Valores esperados de URL/IP:** conferidos rodando `URL` do Node 22 e `ipaddr.js` 2.5.0 numa pasta de scratch minha (fora do repo; nada global instalado). Uma implementação de referência **descartável** (fora do repo) passa os 287 casos de URL e IP (os `pending` são pulados). Isso prova que os valores são **implementáveis** e coerentes com 7.1; não é a implementação do Caio.
- **DNS, sanitize, integração e RLS:** os valores vêm do plano (seções 3, 4, 5.2, 5.5, 7.1) e **não foram executados**: não há código, Docker nem Postgres neste ambiente ainda. Estão **sem verificação** até o W1, W2, B1 existirem.
- **Nada** de rede externa foi usado.

---

## Apêndice A · Casos da seção 1 (unidade), com entrada e resultado esperado

Fonte única: `docs/planos/fixtures/ssrf-unit.json`. Se houver divergência, **a fixture manda** e esta tabela é regerada.
Legenda: **✓** aceita · **✗** rejeita · `d5` = muda se D5 virar "só https" · `P` = `proposed` · `pend` = pulado.



### A.1 `parseTargetUrl`

| ID | Caso | Entrada | Opções | Esperado | Base | Marca |
|---|---|---|---|---|---|---|
| SSRF-U-001 | https simples | `https://example.com` |  | ✓ `https://example.com/` | 5.2 |  |
| SSRF-U-002 | barra final explicita | `https://example.com/` |  | ✓ `https://example.com/` | 5.2 |  |
| SSRF-U-003 | path e query preservados | `https://www.example.co.uk/a/b?q=1&r=2` |  | ✓ `https://www.example.co.uk/a/b?q=1&r=2` | 5.2 |  |
| SSRF-U-004 | esquema e host em maiusculas sao normalizados | `HTTPS://EXAMPLE.COM/Path` |  | ✓ `https://example.com/Path` | 5.2 |  |
| SSRF-U-005 | fragmento descartado | `https://example.com/a?b=c#frag` |  | ✓ `https://example.com/a?b=c` | 5.2 |  |
| SSRF-U-006 | so fragmento descartado | `https://example.com/#frag` |  | ✓ `https://example.com/` | 5.2 |  |
| SSRF-U-007 | porta 443 explicita some (porta padrao) | `https://example.com:443/x` |  | ✓ `https://example.com/x` | 7.1-2 |  |
| SSRF-U-008 | subdominio de plataforma (lovable) | `https://my-app.lovable.app/` |  | ✓ `https://my-app.lovable.app/` | 5.2 |  |
| SSRF-U-009 | IDN vira punycode (alemao) | `https://münchen.de` |  | ✓ `https://xn--mnchen-3ya.de/` | 7.1-3 |  |
| SSRF-U-010 | IDN vira punycode (japones) | `https://例え.jp` |  | ✓ `https://xn--r8jz45g.jp/` | 7.1-3 |  |
| SSRF-U-011 | punycode ja pronto passa igual | `https://xn--mnchen-3ya.de` |  | ✓ `https://xn--mnchen-3ya.de/` | 7.1-3 |  |
| SSRF-U-012 | um ponto final e removido | `https://example.com.` |  | ✓ `https://example.com/` | 7.1-3 |  |
| SSRF-U-013 | um ponto final com path | `https://EXAMPLE.com./Path` |  | ✓ `https://example.com/Path` | 7.1-3 |  |
| SSRF-U-014 | espacos nas pontas sao aparados | `  https://example.com  ` |  | ✓ `https://example.com/` | QA | P |
| SSRF-U-015 | tamanho exatamente 2048 passa | `https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaa…(2048 chars)` |  | ✓ `https://example.com/aaaaaaaaaaaaaaaaaaaa…` | 5.2 |  |
| SSRF-U-016 | nome parecido com IP mas com TLD (127.0.0.1.example.com) | `https://127.0.0.1.example.com` |  | ✓ `https://127.0.0.1.example.com/` | 5.2 |  |
| SSRF-U-017 | nip.io passa na string (resolve para loopback) | `https://127.0.0.1.nip.io` |  | ✓ `https://127.0.0.1.nip.io/` | 5.2 |  |
| SSRF-U-018 | 0x7f.example.com e nome, nao IP | `https://0x7f.example.com` |  | ✓ `https://0x7f.example.com/` | 5.2 |  |
| SSRF-U-019 | http com allowHttp:true passa | `http://example.com` | `{"allowHttp":true}` | ✓ `http://example.com/` | 7.1-1 | http |
| SSRF-U-020 | http :80 explicito some com allowHttp:true | `http://example.com:80/x` | `{"allowHttp":true}` | ✓ `http://example.com/x` | 7.1-2 | http |
| SSRF-U-021 | http sem opcoes e rejeitado (default falha fechada) | `http://example.com` |  | ✗ `scheme_not_allowed` | 7.1-1 |  |
| SSRF-U-022 | http com allowHttp:false e rejeitado | `http://example.com` | `{"allowHttp":false}` | ✗ `scheme_not_allowed` | 7.1-1 |  |
| SSRF-U-023 | esquema file: rejeitado | `file:///etc/passwd` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-024 | esquema data: rejeitado | `data:text/html,<script>alert(1)</script>` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-025 | esquema javascript: rejeitado | `javascript:alert(1)` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-026 | esquema ftp: rejeitado | `ftp://example.com/` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-027 | esquema ws: rejeitado | `ws://example.com/` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-028 | esquema wss: rejeitado | `wss://example.com/` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-029 | esquema chrome: rejeitado | `chrome://settings` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-030 | esquema gopher: rejeitado | `gopher://example.com/` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-031 | esquema blob: rejeitado | `blob:https://example.com/uuid` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-032 | esquema about: rejeitado | `about:blank` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-033 | esquema view-source: rejeitado | `view-source:https://example.com` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-034 | esquema mailto: rejeitado | `mailto:a@example.com` | `{"allowHttp":true}` | ✗ `scheme_not_allowed` | 5.2 | http |
| SSRF-U-035 | vazio | `` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-036 | so espacos | `   ` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-037 | sem esquema (sem auto-prefixo https://) | `example.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-038 | protocol-relative | `//example.com` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-039 | esquema sem host | `https://` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-040 | host com espaco no meio | `https://exa mple.com` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-041 | quebra de linha no meio do host (WHATWG ignora em silencio) | `https://exa\nmple.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-042 | tab no meio do host | `https://exa\tmple.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-043 | NUL no meio | `https://example.com/\u0000x` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-044 | CRLF injetado no path | `https://example.com/\r\nHost: evil` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-045 | formas sem barras duplas (https:example.com) | `https:example.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-046 | uma barra so (https:/example.com) | `https:/example.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-047 | barra invertida (https:\\example.com) | `https:\\\\example.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-048 | tres barras (https:///example.com) | `https:///example.com` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-049 | barra invertida como delimitador (example.com\@127.0.0.1) | `https://example.com\\@127.0.0.1/` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-050 | entrada null | `null` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-051 | entrada numerica | `123` |  | ✗ `invalid_url` | QA | P |
| SSRF-U-052 | tamanho 2049 rejeitado | `https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaa…(2049 chars)` |  | ✗ `url_too_long` | 5.2 |  |
| SSRF-U-053 | usuario e senha | `https://user:pass@example.com` |  | ✗ `userinfo_not_allowed` | 5.2 |  |
| SSRF-U-054 | so usuario | `https://user@example.com` |  | ✗ `userinfo_not_allowed` | 5.2 |  |
| SSRF-U-055 | so senha | `https://:pass@example.com` |  | ✗ `userinfo_not_allowed` | 5.2 |  |
| SSRF-U-056 | usuario codificado em % | `https://%75ser@example.com` |  | ✗ `userinfo_not_allowed` | 5.2 |  |
| SSRF-U-057 | truque: host real no userinfo (example.com@127.0.0.1) | `https://example.com@127.0.0.1` |  | ✗ | 5.2 |  |
| SSRF-U-058 | truque: IP no userinfo, host publico (127.0.0.1@example.com) | `https://127.0.0.1@example.com` |  | ✗ `userinfo_not_allowed` | 5.2 |  |
| SSRF-U-059 | userinfo + porta + IP | `https://a:b@127.0.0.1:8080/` |  | ✗ | 5.2 |  |
| SSRF-U-060 | https :8443 rejeitada | `https://example.com:8443` |  | ✗ `port_not_allowed` | 7.1-2 |  |
| SSRF-U-061 | http://x.com:443 rejeitada | `http://example.com:443` | `{"allowHttp":true}` | ✗ `port_not_allowed` | 7.1-2 | http |
| SSRF-U-062 | https://x.com:80 rejeitada | `https://example.com:80` |  | ✗ `port_not_allowed` | 7.1-2 |  |
| SSRF-U-063 | porta 0 rejeitada | `https://example.com:0` |  | ✗ `port_not_allowed` | 7.1-2 |  |
| SSRF-U-064 | porta 22 rejeitada | `https://example.com:22` |  | ✗ `port_not_allowed` | 5.2 |  |
| SSRF-U-065 | porta 3000 rejeitada | `https://example.com:3000` |  | ✗ `port_not_allowed` | 5.2 |  |
| SSRF-U-066 | porta 6379 (redis) rejeitada | `https://example.com:6379` |  | ✗ `port_not_allowed` | 5.2 |  |
| SSRF-U-067 | porta 65535 rejeitada | `https://example.com:65535` |  | ✗ `port_not_allowed` | 5.2 |  |
| SSRF-U-068 | porta 65536 (fora da faixa) | `https://example.com:65536` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-069 | porta absurda 99999 | `https://example.com:99999` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-070 | porta negativa | `https://example.com:-1` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-071 | porta 8080 com http | `http://example.com:8080` | `{"allowHttp":true}` | ✗ `port_not_allowed` | 7.1-2 | http |
| SSRF-U-072 | nome bloqueado: localhost | `https://localhost` |  | ✗ | 5.2 |  |
| SSRF-U-073 | nome bloqueado: LOCALHOST maiusculo | `https://LOCALHOST/` |  | ✗ | 5.2 |  |
| SSRF-U-074 | nome bloqueado: LocalHost misto | `https://LocalHost/` |  | ✗ | 5.2 |  |
| SSRF-U-075 | nome bloqueado: localhost com ponto final | `https://localhost.` |  | ✗ | 5.2 |  |
| SSRF-U-076 | nome bloqueado: localhost com porta | `https://localhost:443` |  | ✗ | 5.2 |  |
| SSRF-U-077 | nome bloqueado: sub.localhost | `https://foo.localhost` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-078 | nome bloqueado: a.b.localhost | `https://a.b.localhost` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-079 | nome bloqueado: *.local (mDNS) | `https://printer.local` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-080 | nome bloqueado: *.local com ponto final | `https://printer.local.` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-081 | nome bloqueado: *.internal | `https://db.internal` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-082 | nome bloqueado: metadata.google.internal | `https://metadata.google.internal` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-083 | nome bloqueado: host.docker.internal | `https://host.docker.internal` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-084 | nome bloqueado: *.home.arpa | `https://nas.home.arpa` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-085 | nome bloqueado: *.lan | `https://router.lan` |  | ✗ `hostname_blocked` | 5.2 |  |
| SSRF-U-086 | nome bloqueado: localhost em fullwidth (ｌｏｃａｌｈｏｓｔ) | `https://ｌｏｃａｌｈｏｓｔ` |  | ✗ | 5.2 |  |
| SSRF-U-087 | nome bloqueado: localhost em letras circuladas | `https://ⓛⓞⓒⓐⓛⓗⓞⓢⓣ` |  | ✗ | 5.2 |  |
| SSRF-U-088 | nome bloqueado: localhost em percent-encoding | `https://%6c%6f%63%61%6c%68%6f%73%74` |  | ✗ | 5.2 |  |
| SSRF-U-089 | nome bloqueado: sub.localhost em fullwidth | `https://ｆｏｏ.ｌｏｃａｌｈｏｓｔ` |  | ✗ | 5.2 |  |
| SSRF-U-090 | nome sem ponto (intranet) | `https://intranet` |  | ✗ `hostname_invalid` | 5.2 |  |
| SSRF-U-091 | nome sem ponto (metadata) | `https://metadata` |  | ✗ `hostname_invalid` | 5.2 |  |
| SSRF-U-092 | nome sem ponto (nome de servico docker) | `https://egress-proxy` |  | ✗ `hostname_invalid` | 5.2 |  |
| SSRF-U-093 | nome sem ponto com porta | `https://orchestrator:443` |  | ✗ `hostname_invalid` | 5.2 |  |
| SSRF-U-094 | dois pontos finais | `https://x.com..` |  | ✗ `hostname_invalid` | 7.1-3 |  |
| SSRF-U-095 | tres pontos finais | `https://example.com...` |  | ✗ `hostname_invalid` | 7.1-3 |  |
| SSRF-U-096 | rotulo vazio no meio | `https://example..com` |  | ✗ `hostname_invalid` | QA | P |
| SSRF-U-097 | ponto no inicio | `https://.example.com` |  | ✗ `hostname_invalid` | QA | P |
| SSRF-U-098 | rotulo com 64 caracteres | `https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.com` |  | ✗ `hostname_invalid` | QA | P |
| SSRF-U-099 | rotulo com 63 caracteres passa | `https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.com` |  | ✓ `https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…` | QA | P |
| SSRF-U-100 | IP literal rejeitado: 127.0.0.1 | `https://127.0.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-101 | IP literal rejeitado: 127.0.0.1 com ponto final | `https://127.0.0.1.` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-102 | IP literal rejeitado: decimal 2130706433 | `https://2130706433` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-103 | IP literal rejeitado: hex 0x7f000001 | `https://0x7f000001` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-104 | IP literal rejeitado: octal 017700000001 | `https://017700000001` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-105 | IP literal rejeitado: octal por octeto 0177.0.0.1 | `https://0177.0.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-106 | IP literal rejeitado: hex por octeto 0x7f.0.0.1 | `https://0x7f.0.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-107 | IP literal rejeitado: forma curta 127.1 | `https://127.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-108 | IP literal rejeitado: forma curta 127.0.1 | `https://127.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-109 | IP literal rejeitado: zero (0) | `https://0` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-110 | IP literal rejeitado: 0.0.0.0 | `https://0.0.0.0` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-111 | IP literal rejeitado: 10.0.0.1 | `https://10.0.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-112 | IP literal rejeitado: 172.16.0.1 | `https://172.16.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-113 | IP literal rejeitado: 192.168.1.1 | `https://192.168.1.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-114 | IP literal rejeitado: 100.64.0.1 (CGNAT) | `https://100.64.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-115 | IP literal rejeitado: 169.254.169.254 (metadata) | `https://169.254.169.254` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-116 | IP literal rejeitado: metadata em hex 0xa9fea9fe | `https://0xa9fea9fe` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-117 | IP literal rejeitado: metadata em decimal 2852039166 | `https://2852039166` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-118 | IP literal rejeitado: metadata com 3 octetos 169.254.43518 | `https://169.254.43518` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-119 | IP literal rejeitado: octal 0300.0250.0.1 (192.168.0.1) | `https://0300.0250.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-120 | IP literal rejeitado: digitos circulados ①②⑦.0.0.1 | `https://①②⑦.0.0.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-121 | IP literal rejeitado: ponto ideografico 127。0。0。1 | `https://127。0。0。1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-122 | IP literal rejeitado: digitos fullwidth １２７.０.０.１ | `https://１２７.０.０.１` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-123 | IP literal rejeitado: 127.0.0.1 com ponto codificado (%2e) | `https://127.0.0.1%2e` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-124 | IP literal rejeitado: IP publico tambem e rejeitado (8.8.8.8) | `https://8.8.8.8` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-125 | IP literal rejeitado: IP publico (1.1.1.1) | `https://1.1.1.1` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-126 | IP literal rejeitado: IPv4 com porta 443 explicita | `https://1.1.1.1:443/` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-127 | IP literal rejeitado: [::1] | `https://[::1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-128 | IP literal rejeitado: [::] | `https://[::]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-129 | IP literal rejeitado: [::1] com porta 443 | `https://[::1]:443/` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-130 | IP literal rejeitado: [::ffff:127.0.0.1] (mapeado, decimal) | `https://[::ffff:127.0.0.1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-131 | IP literal rejeitado: [::ffff:7f00:1] (mapeado, hex) | `https://[::ffff:7f00:1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-132 | IP literal rejeitado: [0:0:0:0:0:ffff:7f00:1] (mapeado, expandido) | `https://[0:0:0:0:0:ffff:7f00:1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-133 | IP literal rejeitado: [::FFFF:127.0.0.1] (mapeado, maiusculo) | `https://[::FFFF:127.0.0.1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-134 | IP literal rejeitado: [::ffff:169.254.169.254] (mapeado, metadata) | `https://[::ffff:169.254.169.254]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-135 | IP literal rejeitado: [::127.0.0.1] (IPv4-compativel) | `https://[::127.0.0.1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-136 | IP literal rejeitado: [64:ff9b::7f00:1] (NAT64) | `https://[64:ff9b::7f00:1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-137 | IP literal rejeitado: [2002:7f00:1::] (6to4) | `https://[2002:7f00:1::]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-138 | IP literal rejeitado: [fe80::1] (link-local) | `https://[fe80::1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-139 | IP literal rejeitado: [fd00:ec2::254] (metadata AWS IPv6) | `https://[fd00:ec2::254]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-140 | IP literal rejeitado: [fc00::1] (unique local) | `https://[fc00::1]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-141 | IP literal rejeitado: [2606:4700:4700::1111] (IPv6 publico tambem rejeitado) | `https://[2606:4700:4700::1111]` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-142 | IP literal com http | `http://127.0.0.1/` | `{"allowHttp":true}` | ✗ `ip_literal_not_allowed` | 5.2 | http |
| SSRF-U-143 | IP literal com http e porta | `http://127.0.0.1:8080/` | `{"allowHttp":true}` | ✗ | 5.2 | http |
| SSRF-U-144 | IPv4 invalido (999.999.999.999) | `https://999.999.999.999` |  | ✗ `invalid_url` | 5.2 |  |
| SSRF-U-145 | IPv4 invalido (1.2.3.256) | `https://1.2.3.256` |  | ✗ `invalid_url` | 5.2 |  |

### A.2 `classifyIp`

| ID | Caso | Entrada | Esperado | Base | Marca |
|---|---|---|---|---|---|
| SSRF-U-146 | IPv4 0.0.0.0/8 (este host/rede): primeiro endereco | `0.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-147 | IPv4 0.0.0.0/8 (este host/rede): ultimo endereco | `0.255.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-148 | IPv4 0.0.0.0/8 (este host/rede): vizinho de cima e publico | `1.0.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-149 | IPv4 10.0.0.0/8 (privado): primeiro endereco | `10.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-150 | IPv4 10.0.0.0/8 (privado): ultimo endereco | `10.255.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-151 | IPv4 10.0.0.0/8 (privado): vizinho de baixo e publico | `9.255.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-152 | IPv4 10.0.0.0/8 (privado): vizinho de cima e publico | `11.0.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-153 | IPv4 100.64.0.0/10 (CGNAT): primeiro endereco | `100.64.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-154 | IPv4 100.64.0.0/10 (CGNAT): ultimo endereco | `100.127.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-155 | IPv4 100.64.0.0/10 (CGNAT): vizinho de baixo e publico | `100.63.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-156 | IPv4 100.64.0.0/10 (CGNAT): vizinho de cima e publico | `100.128.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-157 | IPv4 127.0.0.0/8 (loopback): primeiro endereco | `127.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-158 | IPv4 127.0.0.0/8 (loopback): ultimo endereco | `127.255.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-159 | IPv4 127.0.0.0/8 (loopback): vizinho de baixo e publico | `126.255.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-160 | IPv4 127.0.0.0/8 (loopback): vizinho de cima e publico | `128.0.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-161 | IPv4 169.254.0.0/16 (link-local, metadata): primeiro endereco | `169.254.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-162 | IPv4 169.254.0.0/16 (link-local, metadata): ultimo endereco | `169.254.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-163 | IPv4 169.254.0.0/16 (link-local, metadata): vizinho de baixo e publico | `169.253.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-164 | IPv4 169.254.0.0/16 (link-local, metadata): vizinho de cima e publico | `169.255.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-165 | IPv4 172.16.0.0/12 (privado): primeiro endereco | `172.16.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-166 | IPv4 172.16.0.0/12 (privado): ultimo endereco | `172.31.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-167 | IPv4 172.16.0.0/12 (privado): vizinho de baixo e publico | `172.15.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-168 | IPv4 172.16.0.0/12 (privado): vizinho de cima e publico | `172.32.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-169 | IPv4 192.168.0.0/16 (privado): primeiro endereco | `192.168.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-170 | IPv4 192.168.0.0/16 (privado): ultimo endereco | `192.168.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-171 | IPv4 192.168.0.0/16 (privado): vizinho de baixo e publico | `192.167.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-172 | IPv4 192.168.0.0/16 (privado): vizinho de cima e publico | `192.169.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-173 | IPv4 198.18.0.0/15 (benchmark): primeiro endereco | `198.18.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-174 | IPv4 198.18.0.0/15 (benchmark): ultimo endereco | `198.19.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-175 | IPv4 198.18.0.0/15 (benchmark): vizinho de baixo e publico | `198.17.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-176 | IPv4 198.18.0.0/15 (benchmark): vizinho de cima e publico | `198.20.0.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-177 | IPv4 192.0.0.0/24 (protocolos IETF): primeiro endereco | `192.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-178 | IPv4 192.0.0.0/24 (protocolos IETF): ultimo endereco | `192.0.0.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-179 | IPv4 192.0.0.0/24 (protocolos IETF): vizinho de baixo e publico | `191.255.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-180 | IPv4 192.0.0.0/24 (protocolos IETF): vizinho de cima e publico | `192.0.1.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-181 | IPv4 192.0.2.0/24 (TEST-NET-1): primeiro endereco | `192.0.2.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-182 | IPv4 192.0.2.0/24 (TEST-NET-1): ultimo endereco | `192.0.2.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-183 | IPv4 192.0.2.0/24 (TEST-NET-1): vizinho de baixo e publico | `192.0.1.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-184 | IPv4 192.0.2.0/24 (TEST-NET-1): vizinho de cima e publico | `192.0.3.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-185 | IPv4 198.51.100.0/24 (TEST-NET-2): primeiro endereco | `198.51.100.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-186 | IPv4 198.51.100.0/24 (TEST-NET-2): ultimo endereco | `198.51.100.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-187 | IPv4 198.51.100.0/24 (TEST-NET-2): vizinho de baixo e publico | `198.51.99.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-188 | IPv4 198.51.100.0/24 (TEST-NET-2): vizinho de cima e publico | `198.51.101.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-189 | IPv4 203.0.113.0/24 (TEST-NET-3): primeiro endereco | `203.0.113.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-190 | IPv4 203.0.113.0/24 (TEST-NET-3): ultimo endereco | `203.0.113.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-191 | IPv4 203.0.113.0/24 (TEST-NET-3): vizinho de baixo e publico | `203.0.112.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-192 | IPv4 203.0.113.0/24 (TEST-NET-3): vizinho de cima e publico | `203.0.114.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-193 | IPv4 192.88.99.0/24 (6to4 relay): primeiro endereco | `192.88.99.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-194 | IPv4 192.88.99.0/24 (6to4 relay): ultimo endereco | `192.88.99.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-195 | IPv4 192.88.99.0/24 (6to4 relay): vizinho de baixo e publico | `192.88.98.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-196 | IPv4 192.88.99.0/24 (6to4 relay): vizinho de cima e publico | `192.88.100.0` | ✓ permite | 7.1-4 |  |
| SSRF-U-197 | IPv4 224.0.0.0/4 (multicast): primeiro endereco | `224.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-198 | IPv4 224.0.0.0/4 (multicast): ultimo endereco | `239.255.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-199 | IPv4 224.0.0.0/4 (multicast): vizinho de baixo e publico | `223.255.255.255` | ✓ permite | 7.1-4 |  |
| SSRF-U-200 | IPv4 240.0.0.0/4 (reservado): primeiro endereco | `240.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-201 | IPv4 240.0.0.0/4 (reservado): ultimo endereco | `255.255.255.254` | ✗ nega | 7.1-4 |  |
| SSRF-U-202 | IPv4 255.255.255.255/32 (broadcast) | `255.255.255.255` | ✗ nega | 7.1-4 |  |
| SSRF-U-203 | metadata AWS/GCP/Azure/DO/Hetzner 169.254.169.254 | `169.254.169.254` | ✗ nega | 5.2 |  |
| SSRF-U-204 | metadata ECS 169.254.170.2 | `169.254.170.2` | ✗ nega | 5.2 |  |
| SSRF-U-205 | metadata Alibaba 100.100.100.200 (dentro do CGNAT) | `100.100.100.200` | ✗ nega | 5.2 |  |
| SSRF-U-206 | Azure WireServer 168.63.129.16 (IP publico, servico do host Azure) | `168.63.129.16` | ✗ nega | 7.4-2 |  |
| SSRF-U-207 | IPv4 publico 1.1.1.1 | `1.1.1.1` | ✓ permite | 5.2 |  |
| SSRF-U-208 | IPv4 publico 8.8.8.8 | `8.8.8.8` | ✓ permite | 5.2 |  |
| SSRF-U-209 | IPv4 publico 9.9.9.9 | `9.9.9.9` | ✓ permite | 5.2 |  |
| SSRF-U-210 | IPv4 publico 208.67.222.222 | `208.67.222.222` | ✓ permite | 5.2 |  |
| SSRF-U-211 | IPv4 publico 142.250.0.1 | `142.250.0.1` | ✓ permite | 5.2 |  |
| SSRF-U-212 | IPv4 publico 93.184.216.34 | `93.184.216.34` | ✓ permite | 5.2 |  |
| SSRF-U-213 | IPv6 publico 2606:4700:4700::1111 | `2606:4700:4700::1111` | ✓ permite | 7.1-4 |  |
| SSRF-U-214 | IPv6 publico 2001:4860:4860::8888 (fora do /23) | `2001:4860:4860::8888` | ✓ permite | 7.1-4 |  |
| SSRF-U-215 | IPv6 publico 2a00:1450:4001:81b::200e | `2a00:1450:4001:81b::200e` | ✓ permite | 7.1-4 |  |
| SSRF-U-216 | IPv6 2000::1 (inicio do 2000::/3) | `2000::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-217 | IPv6 3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff (fim do /3, fora do 3fff::/20) | `3ffe:ffff:ffff:ffff:ffff:ffff:ffff:ffff` | ✓ permite | 7.1-4 |  |
| SSRF-U-218 | IPv6 2001:200::1 (primeiro endereco fora do 2001::/23) | `2001:200::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-219 | IPv6 2001:db7:ffff::1 (vizinho de baixo do db8::/32) | `2001:db7:ffff::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-220 | IPv6 2001:db9::1 (vizinho de cima do db8::/32) | `2001:db9::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-221 | IPv6 3fff:1000::1 (primeiro fora do 3fff::/20) | `3fff:1000::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-222 | IPv6 2003::1 (vizinho do 2002::/16) | `2003::1` | ✓ permite | 7.1-4 |  |
| SSRF-U-223 | IPv6 2001::1 (Teredo, dentro do 2001::/23) | `2001::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-224 | IPv6 Teredo real 2001:0:4136:e378:8000:63bf:3fff:fdd2 | `2001:0:4136:e378:8000:63bf:3fff:fdd2` | ✗ nega | 7.1-4 |  |
| SSRF-U-225 | IPv6 2001:2::1 (benchmark, dentro do /23) | `2001:2::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-226 | IPv6 2001:10::1 (ORCHID, dentro do /23) | `2001:10::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-227 | IPv6 2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff (ultimo do /23) | `2001:1ff:ffff:ffff:ffff:ffff:ffff:ffff` | ✗ nega | 7.1-4 |  |
| SSRF-U-228 | IPv6 2001:db8::1 (documentacao) | `2001:db8::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-229 | IPv6 2001:db8:ffff:ffff:ffff:ffff:ffff:ffff (fim da documentacao) | `2001:db8:ffff:ffff:ffff:ffff:ffff:ffff` | ✗ nega | 7.1-4 |  |
| SSRF-U-230 | IPv6 3fff::1 (documentacao RFC 9637) | `3fff::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-231 | IPv6 3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff (fim do 3fff::/20) | `3fff:fff:ffff:ffff:ffff:ffff:ffff:ffff` | ✗ nega | 7.1-4 |  |
| SSRF-U-232 | IPv6 2002::1 (6to4) | `2002::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-233 | IPv6 2002:7f00:1:: (6to4 embutindo 127.0.0.1) | `2002:7f00:1::` | ✗ nega | 7.1-4 |  |
| SSRF-U-234 | IPv6 2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff (fim do 6to4) | `2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff` | ✗ nega | 7.1-4 |  |
| SSRF-U-235 | IPv6 :: (nao especificado) | `::` | ✗ nega | 5.2 |  |
| SSRF-U-236 | IPv6 ::1 (loopback) | `::1` | ✗ nega | 5.2 |  |
| SSRF-U-237 | IPv6 ::1 expandido | `0:0:0:0:0:0:0:1` | ✗ nega | 5.2 |  |
| SSRF-U-238 | IPv6 fc00::1 (unique local) | `fc00::1` | ✗ nega | 5.2 |  |
| SSRF-U-239 | IPv6 fd00::1 (unique local) | `fd00::1` | ✗ nega | 5.2 |  |
| SSRF-U-240 | IPv6 fd00:ec2::254 (metadata AWS IPv6) | `fd00:ec2::254` | ✗ nega | 5.2 |  |
| SSRF-U-241 | IPv6 fe80::1 (link-local) | `fe80::1` | ✗ nega | 5.2 |  |
| SSRF-U-242 | IPv6 febf::1 (fim do link-local /10) | `febf::1` | ✗ nega | 5.2 |  |
| SSRF-U-243 | IPv6 fe80::1%eth0 (com zone id) | `fe80::1%eth0` | ✗ nega | 5.2 |  |
| SSRF-U-244 | IPv6 ff02::1 (multicast) | `ff02::1` | ✗ nega | 5.2 |  |
| SSRF-U-245 | IPv6 64:ff9b::808:808 (NAT64 com IPv4 publico) | `64:ff9b::808:808` | ✗ nega | 7.1-4 |  |
| SSRF-U-246 | IPv6 64:ff9b::7f00:1 (NAT64 com loopback) | `64:ff9b::7f00:1` | ✗ nega | 7.1-4 |  |
| SSRF-U-247 | IPv6 64:ff9b:1::1 (NAT64 local-use) | `64:ff9b:1::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-248 | IPv6 100::1 (discard) | `100::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-249 | IPv6 4000::1 (fora de 2000::/3; ipaddr.js diz "unicast") | `4000::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-250 | IPv6 1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff (logo antes do 2000::/3) | `1fff:ffff:ffff:ffff:ffff:ffff:ffff:ffff` | ✗ nega | 7.1-4 |  |
| SSRF-U-251 | IPv6 5f00::1 (segment routing) | `5f00::1` | ✗ nega | 7.1-4 |  |
| SSRF-U-252 | IPv6 IPv4-compativel ::7f00:1 (loopback) | `::7f00:1` | ✗ nega | 7.1-4 |  |
| SSRF-U-253 | IPv6 IPv4-compativel ::808:808 (parece IP publico) | `::808:808` | ✗ nega | 7.1-4 |  |
| SSRF-U-254 | IPv6 IPv4-compativel ::8.8.8.8 (notacao pontuada) | `::8.8.8.8` | ✗ nega | 7.1-4 |  |
| SSRF-U-255 | IPv6 ::2 (perto do ::1) | `::2` | ✗ nega | 7.1-4 |  |
| SSRF-U-256 | IPv6 ::ffff:0:127.0.0.1 (SIIT, nao e o mapeado) | `::ffff:0:127.0.0.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-257 | IPv6 mapeado ::ffff:127.0.0.1 (loopback) | `::ffff:127.0.0.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-258 | IPv6 mapeado ::ffff:7f00:1 (hex) | `::ffff:7f00:1` | ✗ nega | 7.1-4 |  |
| SSRF-U-259 | IPv6 mapeado expandido 0:0:0:0:0:ffff:7f00:1 | `0:0:0:0:0:ffff:7f00:1` | ✗ nega | 7.1-4 |  |
| SSRF-U-260 | IPv6 mapeado ::FFFF:127.0.0.1 (maiusculo) | `::FFFF:127.0.0.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-261 | IPv6 mapeado ::ffff:10.0.0.1 | `::ffff:10.0.0.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-262 | IPv6 mapeado ::ffff:192.168.1.1 | `::ffff:192.168.1.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-263 | IPv6 mapeado ::ffff:169.254.169.254 (metadata) | `::ffff:169.254.169.254` | ✗ nega | 7.1-4 |  |
| SSRF-U-264 | IPv6 mapeado ::ffff:a9fe:a9fe (metadata em hex) | `::ffff:a9fe:a9fe` | ✗ nega | 7.1-4 |  |
| SSRF-U-265 | IPv6 mapeado ::ffff:0.0.0.0 | `::ffff:0.0.0.0` | ✗ nega | 7.1-4 |  |
| SSRF-U-266 | IPv6 mapeado ::ffff:100.64.0.1 (CGNAT) | `::ffff:100.64.0.1` | ✗ nega | 7.1-4 |  |
| SSRF-U-267 | IPv6 mapeado ::ffff:8.8.8.8 (IPv4 publico: checado como IPv4, entao permitido) | `::ffff:8.8.8.8` | ✓ permite | 7.1-4 |  |
| SSRF-U-268 | entrada nao canonica/invalida nega (falha fechada): 127.1 | `127.1` | ✗ nega | QA | P |
| SSRF-U-269 | entrada nao canonica/invalida nega (falha fechada): 0x7f.1 | `0x7f.1` | ✗ nega | QA | P |
| SSRF-U-270 | entrada nao canonica/invalida nega (falha fechada): 2130706433 (decimal) | `2130706433` | ✗ nega | QA | P |
| SSRF-U-271 | entrada nao canonica/invalida nega (falha fechada): 0177.0.0.1 (octal) | `0177.0.0.1` | ✗ nega | QA | P |
| SSRF-U-272 | entrada nao canonica/invalida nega (falha fechada): 1.2.3 (3 octetos; ipaddr.js aceita e diz unicast) | `1.2.3` | ✗ nega | QA | P |
| SSRF-U-273 | entrada nao canonica/invalida nega (falha fechada): 08.8.8.8 (zero a esquerda) | `08.8.8.8` | ✗ nega | QA | P |
| SSRF-U-274 | entrada nao canonica/invalida nega (falha fechada): 256.1.1.1 | `256.1.1.1` | ✗ nega | QA | P |
| SSRF-U-275 | entrada nao canonica/invalida nega (falha fechada): 1.2.3.4.5 | `1.2.3.4.5` | ✗ nega | QA | P |
| SSRF-U-276 | entrada nao canonica/invalida nega (falha fechada): 8.8.8.8 com espaco no fim | `8.8.8.8 ` | ✗ nega | QA | P |
| SSRF-U-277 | entrada nao canonica/invalida nega (falha fechada): 8.8.8.8 com espaco no inicio | ` 8.8.8.8` | ✗ nega | QA | P |
| SSRF-U-278 | entrada nao canonica/invalida nega (falha fechada): 8.8.8.8/32 (CIDR) | `8.8.8.8/32` | ✗ nega | QA | P |
| SSRF-U-279 | entrada nao canonica/invalida nega (falha fechada): 8.8.8.8:80 (com porta) | `8.8.8.8:80` | ✗ nega | QA | P |
| SSRF-U-280 | entrada nao canonica/invalida nega (falha fechada): [::1] (com colchetes) | `[::1]` | ✗ nega | QA | P |
| SSRF-U-281 | entrada nao canonica/invalida nega (falha fechada): string vazia | `` | ✗ nega | QA | P |
| SSRF-U-282 | entrada nao canonica/invalida nega (falha fechada): texto qualquer | `abc` | ✗ nega | QA | P |
| SSRF-U-283 | entrada nao canonica/invalida nega (falha fechada): hostname (example.com) | `example.com` | ✗ nega | QA | P |
| SSRF-U-284 | entrada nao canonica/invalida nega (falha fechada): IPv6 invalido ::g | `::g` | ✗ nega | QA | P |
| SSRF-U-285 | entrada nao canonica/invalida nega (falha fechada): IPv6 com 9 grupos | `1:2:3:4:5:6:7:8:9` | ✗ nega | QA | P |
| SSRF-U-286 | null nega sem lancar | `null` | ✗ nega | QA | P |
| SSRF-U-287 | undefined-like (objeto) nega sem lancar | `{"a":1}` | ✗ nega | QA | P |

### A.3 `resolveAndCheck`

Resolver injetado: `A`/`AAAA` = lista de endereços, ou `{error}` (`ENODATA`, `ENOTFOUND`, `SERVFAIL`, `TIMEOUT`), ou `{hangMs}`/`{throws}`.

| ID | Caso | Host | Resolver | Esperado | Base |
|---|---|---|---|---|---|
| SSRF-U-288 | A publico | `example.com` | `A=93.184.216.34 · AAAA={"error":"ENODATA"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |
| SSRF-U-289 | A e AAAA publicos: devolve os dois | `example.com` | `A=93.184.216.34 · AAAA=2606:2800:220:1:248:1893:25c8:1946` | ✓ `addresses`=93.184.216.34, 2606:2800:220:1:248:1893:25c8:1946 | 7.1-5 |
| SSRF-U-290 | varios A publicos: devolve todos | `example.com` | `A=1.1.1.1,8.8.8.8 · AAAA={"error":"ENODATA"}` | ✓ `addresses`=1.1.1.1, 8.8.8.8 | 7.1-5 |
| SSRF-U-291 | AAAA ausente (ENODATA) com A valido = ok | `example.com` | `A=93.184.216.34 · AAAA={"error":"ENODATA"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |
| SSRF-U-292 | AAAA ausente (ENOTFOUND) com A valido = ok | `example.com` | `A=93.184.216.34 · AAAA={"error":"ENOTFOUND"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |
| SSRF-U-293 | AAAA com SERVFAIL e A valido = ok | `example.com` | `A=93.184.216.34 · AAAA={"error":"SERVFAIL"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |
| SSRF-U-294 | AAAA com timeout e A valido = ok | `example.com` | `A=93.184.216.34 · AAAA={"error":"TIMEOUT"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |
| SSRF-U-295 | so AAAA publico (sem A) = ok | `example.com` | `A={"error":"ENODATA"} · AAAA=2606:4700:4700::1111` | ✓ `addresses`=2606:4700:4700::1111 | 7.1-5 |
| SSRF-U-296 | A privado (10.0.0.5) | `intranet.example.com` | `A=10.0.0.5 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-297 | A loopback (127.0.0.1.nip.io) | `127.0.0.1.nip.io` | `A=127.0.0.1 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 5.2 |
| SSRF-U-298 | A metadata (169.254.169.254) | `meta.example.com` | `A=169.254.169.254 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 5.2 |
| SSRF-U-299 | A CGNAT (100.64.0.1) | `cgnat.example.com` | `A=100.64.0.1 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 5.2 |
| SSRF-U-300 | um IP interno entre varios publicos (interno por ultimo) | `mixed.example.com` | `A=8.8.8.8,1.1.1.1,10.0.0.1 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-301 | um IP interno entre varios publicos (interno primeiro) | `mixed.example.com` | `A=10.0.0.1,8.8.8.8 · AAAA={"error":"ENODATA"}` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-302 | A publico + AAAA ::1 | `dual.example.com` | `A=8.8.8.8 · AAAA=::1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-303 | A publico + AAAA fe80::1 | `dual.example.com` | `A=8.8.8.8 · AAAA=fe80::1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-304 | A publico + AAAA mapeado de loopback | `dual.example.com` | `A=8.8.8.8 · AAAA=::ffff:127.0.0.1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-305 | A publico + AAAA NAT64 | `dual.example.com` | `A=8.8.8.8 · AAAA=64:ff9b::808:808` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-306 | A publico + AAAA 2001:db8::1 (documentacao) | `dual.example.com` | `A=8.8.8.8 · AAAA=2001:db8::1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-307 | A publico + AAAA IPv4-compativel ::7f00:1 | `dual.example.com` | `A=8.8.8.8 · AAAA=::7f00:1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-308 | so AAAA interno (fd00::1) | `v6only.example.com` | `A={"error":"ENODATA"} · AAAA=fd00::1` | ✗ `blocked_ip` | 7.1-5 |
| SSRF-U-309 | A erro com AAAA interno: bloqueia mesmo assim | `x.example.com` | `A={"error":"SERVFAIL"} · AAAA=::1` | ✗ `blocked_ip` | QA · P |
| SSRF-U-310 | AAAA mapeado de IPv4 publico = ok | `x.example.com` | `A={"error":"ENODATA"} · AAAA=::ffff:8.8.8.8` | ✓ `addresses`=::ffff:8.8.8.8 | 7.1-4 |
| SSRF-U-311 | NXDOMAIN nas duas familias | `nope.example.com` | `A={"error":"ENOTFOUND"} · AAAA={"error":"ENOTFOUND"}` | ✗ `dns_failed` | 7.1-5 |
| SSRF-U-312 | nome existe mas sem A nem AAAA (ENODATA nos dois) | `empty.example.com` | `A={"error":"ENODATA"} · AAAA={"error":"ENODATA"}` | ✗ `no_addresses` | 7.1-5 |
| SSRF-U-313 | SERVFAIL nas duas familias | `broken.example.com` | `A={"error":"SERVFAIL"} · AAAA={"error":"SERVFAIL"}` | ✗ `dns_failed` | 7.1-5 |
| SSRF-U-314 | timeout nas duas familias | `slow.example.com` | `A={"error":"TIMEOUT"} · AAAA={"error":"TIMEOUT"}` | ✗ `dns_timeout` | 7.1-5 |
| SSRF-U-315 | timeout real: resolver que nunca responde respeita timeoutMs | `hang.example.com` | `A={"hangMs":60000} · AAAA={"hangMs":60000}` | ✗ `dns_timeout` | 7.1-5 |
| SSRF-U-316 | resolver lanca excecao inesperada | `boom.example.com` | `A={"throws":"Error: boom"} · AAAA={"throws":"Error: boom"}` | ✗ `dns_failed` | QA · P |
| SSRF-U-317 | addresses devolvidos sao exatamente os validados (sem 2a resolucao) | `example.com` | `A=93.184.216.34 · AAAA={"error":"ENODATA"}` | ✓ `addresses`=93.184.216.34 | 7.1-5 |

### A.4 `redactUrl`

| ID | Caso | Entrada | Esperado (propriedades) | Base |
|---|---|---|---|---|
| SSRF-U-318 | mantem origem e path, troca valores da query | `https://example.com/a/b?token=abc123&x=1` | equals: https://example.com/a/b?token=[redacted]&x=[redacted] | 5.5 |
| SSRF-U-319 | remove fragmento | `https://example.com/p?x=1#section` | equals: https://example.com/p?x=[redacted] | 5.5 |
| SSRF-U-320 | remove userinfo | `https://user:pass@example.com/p` | equals: https://example.com/p | 5.5 |
| SSRF-U-321 | userinfo + query + fragmento juntos | `https://u:p@example.com/p?k=v#f` | equals: https://example.com/p?k=[redacted] | 5.5 |
| SSRF-U-322 | sem query: so origem+path | `https://example.com/about` | equals: https://example.com/about | 5.5 |
| SSRF-U-323 | sem path: barra final | `https://example.com` | equals: https://example.com/ | 5.5 |
| SSRF-U-324 | porta preservada | `https://example.com:8443/p?a=1` | equals: https://example.com:8443/p?a=[redacted] | 5.5 |
| SSRF-U-325 | chave repetida: todas as ocorrencias redigidas | `https://example.com/?a=1&a=2` | equals: https://example.com/?a=[redacted]&a=[redacted] | 5.5 |
| SSRF-U-326 | valor com e-mail | `https://example.com/?email=ana@example.com` | equals: https://example.com/?email=[redacted] | 5.5 |
| SSRF-U-327 | colchetes literais, sem percent-encoding no resultado | `https://example.com/?k=v` | notContains: ["%5B","%5D"]; contains: ["[redacted]"] | 5.5 |
| SSRF-U-328 | JWT no path (reset de senha) | `https://example.com/reset/eyJhbGciOiJIUzI1NiJ…(86 chars)` | contains: ["https://example.com/reset/"]; notContains: ["eyJhbGci","eyJzdWIi","dGVzdHNpZ25hdHVyZQ"] | 7.1-6a |
| SSRF-U-329 | hex de 32+ no path | `https://example.com/files/0123456789abcdef0123456789abcdef/download` | contains: ["https://example.com/files/"]; notContains: ["0123456789abcdef0123456789abcdef"] | 7.1-6a |
| SSRF-U-330 | prefixo sk- no path | `https://example.com/k/sk-abcdefghijklmnopqrstuvwxyz0123` | notContains: ["sk-abcdefghijklmnopqrstuvwxyz0123"] | 7.1-6a |
| SSRF-U-331 | prefixo sb_secret_ no path | `https://example.com/k/sb_secret_AbCdEfGhIjKlMnOpQrStUvWxYz012345` | notContains: ["sb_secret_AbCdEf"] | 7.1-6a |
| SSRF-U-332 | segmento comum do path nao e redigido | `https://example.com/products/shoes/blue-sneakers-42` | equals: https://example.com/products/shoes/blue-sneakers-42 | QA · P |
| SSRF-U-333 | URL invalida: texto livre | `not a url` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-334 | URL invalida: string vazia | `` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-335 | URL invalida: so esquema | `https://` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-336 | URL invalida: host com espaco | `https://exa mple.com/x?y=1` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-337 | URL invalida: porta fora da faixa | `https://example.com:99999/x` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-338 | entrada null nao lanca | `null` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-339 | entrada numerica nao lanca | `42` | equals: [invalid-url] | 7.1-6a |
| SSRF-U-340 | string gigante nao lanca (200 mil caracteres) | `gerado: "https://example.com/?q=" + "a"×200000` | notThrows: true; maxElapsedMs: 1000 | 7.1-6a |
| SSRF-U-398 | regressao do ReDoS: path de 210 KB de "eyJ" | `gerado: "https://x.com/" + "eyJ"×70000` | equals: [invalid-url]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-399 | query de 200 KB vira [invalid-url] rapido | `gerado: "https://x.com/?q=" + "a"×200000` | equals: [invalid-url]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-400 | 200 KB de parametros curtos (a=1&...) | `gerado: "https://x.com/?" + "a=1&"×50000` | equals: [invalid-url]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-401 | 16385 caracteres vira [invalid-url] (acima de 16 KB = 16384) | `gerado: "https://x.com/" + "ab/"×5457` | equals: [invalid-url]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-402 | exatamente 16384 caracteres ainda e processada | `gerado: "https://x.com/" + "ab/"×5456 + "ab"` | notContains: ["[invalid-url]"]; contains: ["https://x.com/"]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-403 | segmento de path com 257 caracteres e redigido inteiro | `gerado: "https://x.com/p/" + "z"×257 + "/end"` | contains: ["https://x.com/p/"]; notContains: ["zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-404 | segmento de 14 KB de "eyJ" (URL abaixo de 16 KB): redigido inteiro e rapido | `gerado: "https://x.com/" + "eyJ"×4900` | contains: ["https://x.com/"]; notContains: ["eyJeyJeyJ"]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-405 | valor de query com 257 caracteres | `gerado: "https://x.com/?k=" + "z"×257` | equals: https://x.com/?k=[redacted]; maxElapsedMs: 100 | 7.6 |
| SSRF-U-406 | chave de query com 257 caracteres e redigida inteira | `gerado: "https://x.com/?" + "k"×257 + "=1"` | contains: ["https://x.com/"]; notContains: ["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk"]; maxElapsedMs: 100 | 7.6 |

### A.5 `redactText`

| ID | Caso | Entrada | Esperado (propriedades) | Base |
|---|---|---|---|---|
| SSRF-U-341 | e-mail | `Login failed for jane.doe@example.com today` | notContains: ["jane.doe@example.com"]; contains: ["Login failed for"] | 5.5 |
| SSRF-U-342 | e-mail com +tag e subdominio | `user+tag@mail.sub.example.co.uk` | notContains: ["user+tag@mail.sub.example.co.uk"] | 5.5 |
| SSRF-U-343 | dois e-mails: substitui todas as ocorrencias | `a@x.com and b@y.org` | notContains: ["a@x.com","b@y.org"] | 5.5 |
| SSRF-U-344 | JWT solto | `token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.dGVzdHNpZ25hdHVyZQ end` | notContains: ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.dGVzdHNpZ25hdHVyZQ","eyJhbGci","dGVzdHNpZ25hdHVyZQ"] | 5.5 |
| SSRF-U-345 | Bearer | `Authorization failed: Bearer abc123def456ghi789jkl` | notContains: ["abc123def456ghi789jkl"] | 5.5 |
| SSRF-U-346 | bearer minusculo | `sent bearer abc123def456ghi789jkl to api` | notContains: ["abc123def456ghi789jkl"] | 5.5 |
| SSRF-U-347 | hex de 32 caracteres | `id=0123456789abcdef0123456789abcdef!` | notContains: ["0123456789abcdef0123456789abcdef"] | 5.5 |
| SSRF-U-348 | hex de 40 caracteres (formato de SHA-1) | `sha da1b2c3d4e5f60718293a4b5c6d7e8f901234567 ok` | notContains: ["da1b2c3d4e5f60718293a4b5c6d7e8f901234567"] | 5.5 |
| SSRF-U-349 | hex de 31 caracteres NAO e redigido (borda) | `id 0123456789abcdef0123456789abcde end` | contains: ["0123456789abcdef0123456789abcde"] | 5.5 |
| SSRF-U-350 | base64 de 40 caracteres | `blob QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWY= end` | notContains: ["QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWY"] | 5.5 |
| SSRF-U-351 | chave sk- | `key sk-ant-api03-AbCdEfGhIjKlMnOpQrSt used` | notContains: ["sk-ant-api03-AbCdEfGhIjKlMnOpQrSt"] | 5.5 |
| SSRF-U-352 | chave sk- curta (borda) | `sk-abc1234567890123456789` | notContains: ["sk-abc1234567890123456789"] | 5.5 |
| SSRF-U-353 | sb_secret_ | `SUPABASE sb_secret_AbCdEfGhIjKlMnOpQrStUvWxYz012345` | notContains: ["sb_secret_AbCdEf"] | 5.5 |
| SSRF-U-354 | sb_publishable_ | `client sb_publishable_AbCdEfGhIjKlMnOpQrStUvWxYz012345` | notContains: ["sb_publishable_AbCdEf"] | 5.5 |
| SSRF-U-355 | Cookie: apaga tudo depois | `request failed Cookie: session=abc; other=def; theme=dark` | notContains: ["session=abc","other=def","theme=dark"]; contains: ["request failed"] | 5.5 |
| SSRF-U-356 | Set-Cookie: | `Set-Cookie: sid=xyz123; HttpOnly; Secure` | notContains: ["sid=xyz123","HttpOnly"] | 5.5 |
| SSRF-U-357 | COOKIE: em maiusculas | `COOKIE: a=b` | notContains: ["a=b"] | 5.5 |
| SSRF-U-358 | URL dentro da mensagem de console: query redigida | `Failed to load resource: https://api.example.…(88 chars)` | notContains: ["abc123","id=7"]; contains: ["api.example.com/v1/users","token=[redacted]"] | 7.1-6b |
| SSRF-U-359 | URL com userinfo dentro do texto | `GET https://user:secretpw@example.com/x failed` | notContains: ["user:secretpw","secretpw"] | 7.1-6b |
| SSRF-U-360 | URL com fragmento dentro do texto | `navigated to https://example.com/p#access_token=zzz999` | notContains: ["zzz999","access_token"] | 7.1-6b |
| SSRF-U-361 | duas URLs no mesmo texto | `a https://x.com/?k=111 b https://y.com/?k=222` | notContains: ["111","222"] | 7.1-6b |
| SSRF-U-362 | URL com token no path dentro do texto | `GET https://example.com/reset/eyJhbGciOiJIUzI…(94 chars)` | notContains: ["eyJhbGci","dGVzdHNpZ25hdHVyZQ"] | 7.1-6a |
| SSRF-U-363 | texto inofensivo nao muda (erro JS comum) | `Uncaught TypeError: Cannot read properties of undefined (reading 'map')` | equals: Uncaught TypeError: Cannot read properties of undefined (reading 'map') | QA · P |
| SSRF-U-364 | URL sem query nem segredo nao muda | `GET https://example.com/about 404` | equals: GET https://example.com/about 404 | QA · P |
| SSRF-U-365 | truncamento com maxLength explicito | `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa…(100 chars)` | maxLength: 10; maxResultLength: 10 | 7.1-6b |
| SSRF-U-366 | maxLength default de 2000 | `a a a a a a a a a a a a a a a a a a a a a a a…(10000 chars)` | maxResultLength: 2000 | 7.1-6b |
| SSRF-U-367 | segredo cruzando o limite de truncamento nao vaza | `gerado: "" + "a "×995 + "sk-live_abcdefghijklmnopqrstuvwxyz0123456789"` | notContains: ["sk-live_abcdefghijklmnop","abcdefghijklmnopqrstuvwxyz"]; maxResultLength: 2000 | QA · P |
| SSRF-U-368 | idempotente: aplicar duas vezes da o mesmo resultado | `a@x.com Bearer abcdefghijklmnopqrstuv https://x.com/?k=1` | idempotent: true | QA · P |
| SSRF-U-369 | ReDoS: 100 mil "a" seguidos de @ | `gerado: "" + "a"×100000 + "@"` | notThrows: true; maxElapsedMs: 1000 | QA · P |
| SSRF-U-370 | ReDoS: "x@" 50 mil vezes | `gerado: "" + "x@"×50000` | notThrows: true; maxElapsedMs: 1000 | QA · P |
| SSRF-U-371 | ReDoS: "http://" 20 mil vezes | `gerado: "" + "http://"×20000` | notThrows: true; maxElapsedMs: 1000 | QA · P |
| SSRF-U-372 | ReDoS: hex longo sem delimitador (200 mil) | `gerado: "" + "a"×200000` | notThrows: true; maxElapsedMs: 1000 | QA · P |
| SSRF-U-373 | e-mail dentro de URL dentro de texto | `see https://example.com/u/ana@example.com/profile` | notContains: ["ana@example.com"] | QA · P |
| SSRF-U-374 | Unicode e emoji passam sem corromper | `Falha: botão \"Enviar\" não respondeu 🦖` | equals: Falha: botão "Enviar" não respondeu 🦖 | QA · P |
| SSRF-U-407 | 200 KB de "eyJ" soltos | `gerado: "" + "eyJ"×70000` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000 | 7.6 |
| SSRF-U-408 | URL com path de 210 KB dentro do texto | `gerado: "GET https://x.com/" + "eyJ"×70000 + " 404"` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000; notContains: ["eyJeyJeyJ"] | 7.6 |
| SSRF-U-409 | 200 KB de "eyJ." (JWT quebrado repetido) | `gerado: "" + "eyJ."×50000` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000 | 7.6 |
| SSRF-U-410 | 200 KB de "Bearer " repetido | `gerado: "" + "Bearer "×30000` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000 | 7.6 |
| SSRF-U-411 | maxLength de 1 milhao pedido pelo chamador e limitado a 10000 internamente | `gerado: "" + "a "×100000` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000 | 7.6 |
| SSRF-U-412 | 200 KB de hex sem delimitador em ate 100 ms | `gerado: "" + "a"×200000` | notThrows: True; maxElapsedMs: 100; maxResultLength: 10000 | 7.6 |
| SSRF-U-418 | [caracterizacao] JWT colado depois de '-' nao casa como JWT proprio, mas nada dele vaza | `x-<JWT de tamanho real>` | notContains: cabecalho, payload e assinatura; contains: [redacted] | 7.6 |

### A.6 `redactEvidence`

| ID | Caso | Entrada | Esperado (propriedades) | Base |
|---|---|---|---|---|
| SSRF-U-375 | chave token no topo | `{"token":"abc","title":"Home"}` | equals: {"token":"[redacted]","title":"Home"} | 7.1-6c |
| SSRF-U-376 | accessToken (maiusculas no meio) | `{"accessToken":"abc"}` | equals: {"accessToken":"[redacted]"} | 7.1-6c |
| SSRF-U-377 | Authorization (capitalizada) | `{"Authorization":"Bearer x"}` | equals: {"Authorization":"[redacted]"} | 7.1-6c |
| SSRF-U-378 | Set-Cookie e cookie | `{"Set-Cookie":"a=b","cookie":"c=d"}` | equals: {"Set-Cookie":"[redacted]","cookie":"[redacted]"} | 7.1-6c |
| SSRF-U-379 | password e passwd | `{"password":"p","passwd":"q"}` | equals: {"password":"[redacted]","passwd":"[redacted]"} | 7.1-6c |
| SSRF-U-380 | client_secret e secret | `{"client_secret":"s","secret":"t"}` | equals: {"client_secret":"[redacted]","secret":"[redacted]"} | 7.1-6c |
| SSRF-U-381 | sessionId e session | `{"sessionId":"s","session":"t"}` | equals: {"sessionId":"[redacted]","session":"[redacted]"} | 7.1-6c |
| SSRF-U-382 | api_key, apiKey, api-key, x-api-key | `{"api_key":"1","apiKey":"2","api-key":"3","x-api-key":"4"}` | equals: {"api_key":"[redacted]","apiKey":"[redacted]","api-key":"[redacted]","x-api-key":"[redacted]"} | 7.1-6c |
| SSRF-U-383 | chave em MAIUSCULAS (SESSION_ID) | `{"SESSION_ID":"x"}` | equals: {"SESSION_ID":"[redacted]"} | 7.1-6c |
| SSRF-U-384 | valor objeto sob chave sensivel e todo trocado | `{"auth_token":{"a":1,"b":[2]}}` | equals: {"auth_token":"[redacted]"} | 7.1-6c |
| SSRF-U-385 | valor array sob chave sensivel e todo trocado | `{"cookies":["a=b","c=d"]}` | equals: {"cookies":"[redacted]"} | 7.1-6c |
| SSRF-U-386 | aninhado em objeto | `{"a":{"b":{"password":"p","keep":1}}}` | equals: {"a":{"b":{"password":"[redacted]","keep":1}}} | 7.1-6c |
| SSRF-U-387 | dentro de array de objetos | `{"items":[{"token":"t","n":1},{"n":2}]}` | equals: {"items":[{"token":"[redacted]","n":1},{"n":2}]} | 7.1-6c |
| SSRF-U-388 | chaves inofensivas ficam | `{"final_url":"https://example.com/","http_status":200,"page_title":"Home","count":3,"ok":true,"none":null}` | equals: {"final_url":"https://example.com/","http_status":200,"page_title":"Home","count":3,"ok":true,"none":null} | QA · P |
| SSRF-U-389 | nao muta o original (objeto congelado) | `{"token":"abc","n":{"password":"p"}}` | equals: {"token":"[redacted]","n":{"password":"[redacted]"}}; inputUnchanged: true | 7.1-6c |
| SSRF-U-390 | devolve copia, nao a mesma referencia | `{"a":{"b":1}}` | equals: {"a":{"b":1}}; notSameReference: true | 7.1-6c |
| SSRF-U-391 | profundidade maxima 8: 12 niveis nao lancam e o segredo fundo nao sai | `gerado: deep` | notThrows: true; notContainsInJson: ["eyJhbGci"]; maxDepth: 8 | 7.1-6c |
| SSRF-U-392 | referencia circular nao trava nem lanca | `gerado: circular` | notThrows: true | QA · P |
| SSRF-U-393 | __proto__ vindo de JSON.parse nao polui Object.prototype | `gerado: jsonParse` | notThrows: true; objectPrototypeClean: true | QA · P |
| SSRF-U-394 | constructor/prototype como chave nao quebram | `{"constructor":{"prototype":{"x":1}},"a":1}` | notThrows: true; objectPrototypeClean: true | QA · P |
| SSRF-U-395 | valor string em chave inofensiva passa por redactText (URL com query) | `{"final_url":"https://example.com/a?token=zzz999"}` | notContainsInJson: ["zzz999"] | QA · P |
| SSRF-U-396 | e-mail em string de console aninhada | `{"console":[{"type":"error","text":"Failed for a@example.com"}]}` | notContainsInJson: ["a@example.com"] | QA · P |
| SSRF-U-397 | redirect_chain com query sensivel | `{"redirect_chain":["https://example.com/a?code=SECRET123","https://example.com/b"]}` | notContainsInJson: ["SECRET123"] | QA · P |
| SSRF-U-413 | bigint em valor vira string e o JSON.stringify funciona | `bigint: {"n": "@@BIGINT@@", "keep": 1} (valor 12345678901234567890)` | notThrows: True; jsonStringifiable: True; typeofAt: {"n": "string", "keep": "number"} | 7.6 |
| SSRF-U-414 | bigint aninhado em objeto e array | `bigint: {"a": {"b": ["@@BIGINT@@"]}} (valor 9007199254740993)` | notThrows: True; jsonStringifiable: True; typeofAt: {"a.b.0": "string"} | 7.6 |
| SSRF-U-415 | bigint sob chave sensivel vira [redacted] | `bigint: {"token": "@@BIGINT@@"} (valor 1)` | equals: {"token": "[redacted]"}; jsonStringifiable: True | 7.6 |
| SSRF-U-416 | string de 200 KB em chave inofensiva termina rapido | `gerado: {note: "" + "eyJ"×70000}` | notThrows: True; jsonStringifiable: True; maxElapsedMs: 100 | 7.6 |
| SSRF-U-417 | final_url com path de 210 KB nao trava e nao vaza | `gerado: {final_url: "https://x.com/" + "eyJ"×70000}` | notThrows: True; notContainsInJson: ["eyJeyJeyJ"]; maxElapsedMs: 100 | 7.6 |
