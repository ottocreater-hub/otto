# egress-proxy

Camada 3 do SSRF do Dino (plano da Semana 1, seções 5.3 e 7.4): **a única saída do browser para a internet**.
É a camada autoritativa: decide pelo **IP resolvido**, não pelo texto da URL.

## O que faz

| Pedido                                      | Regra                                                                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CONNECT host:443`                          | Único túnel aceito. Qualquer outra porta ⇒ `403` + `port_not_allowed` (sem resolver DNS).                                                                                |
| `GET http://host[:80]/...` (forma absoluta) | Aceito só na porta 80 (e só se `EGRESS_ALLOWED_PORTS` inclui 80). Forma de origem (`GET /x`) e `https://` absoluto ⇒ `400`. Userinfo ⇒ negado. `TRACE`/`TRACK` ⇒ negado. |
| Nome                                        | Minúsculas, **um** ponto final removido. Nome sem ponto (`fake-internal`, `localhost`), `*.localhost/.local/.internal/.home.arpa/.lan` ⇒ negado **sem consultar DNS**.   |
| Literal numérico                            | `2130706433`, `0x7f000001`, `017700000001`, `127.1`, IPv6 com `%zone` ⇒ `ip_literal_non_canonical`. IPv4/IPv6 canônico ⇒ `classifyIp`.                                   |
| Nome público                                | `resolveAndCheck` (A + AAAA, 3 s): **todos** os IPs precisam ser públicos (`classifyIp`); basta um privado para negar.                                                   |
| Conexão                                     | Só nos IPs já conferidos (`net.connect({host: ip})`, até 4 tentativas). **Não há segunda resolução**: não existe caminho de código que reconecte pelo nome.              |

Respostas:

- **Negação de política** ⇒ `403`, cabeçalho `X-Dino-Egress-Deny: <reason>`, corpo fixo curto, e uma linha em `denials.jsonl`.
  Razões: `port_not_allowed`, `blocked_ip`, `hostname_blocked`, `hostname_invalid`, `ip_literal_non_canonical`, `userinfo_not_allowed`, `method_not_allowed`.
- **Falha que não é política** (DNS não resolve, sem endereço, conexão recusada, timeout) ⇒ `502 Bad Gateway` (ou `504 Gateway Timeout` quando o DNS não responde a tempo), **sem** cabeçalho e **sem** registro. O orchestrator só marca `blocked_by_policy` quando acha uma negação no registro (D-5).
- Alvo malformado (porta 0, lixo no host, CRLF) ⇒ `400`, sem registro. Cabeçalhos acima de `EGRESS_MAX_HEADER_BYTES` ⇒ `431`. Acima de `EGRESS_MAX_CONN` conexões ⇒ `503`.
- Respostas HTTP do alvo: cabeçalhos hop-by-hop saem, e **qualquer `X-Dino-Egress-*` vindo do alvo é removido** (o alvo não pode forjar um sinal do proxy). O proxy nunca segue redirecionamento; cada salto volta pelo proxy.
- `Host` é reescrito a partir do alvo; `Proxy-*` e `Upgrade` não passam.
- Cabeçalhos citados no valor de `Connection` também são removidos, na ida e na volta (RFC 9110 §7.6.1).

### Registro de negações (`denials.jsonl`)

Uma linha JSON por negação: `{"ts":"...","host":"...","port":80,"reason":"blocked_ip"}`. **Nunca** path, query, cabeçalhos ou corpo.
Fica no volume nomeado `egress-events`: o proxy escreve; o orchestrator monta somente leitura; o browser nunca monta.
O registro é gravado **antes** de responder, então quem recebe o `403` já encontra a linha.

**Teto:** passando de `EGRESS_DENIAL_LOG_MAX_BYTES` (padrão 5 MiB), o arquivo é renomeado para `denials.jsonl.1` (o `.1` anterior é descartado) e `denials.jsonl` recomeça. No máximo 2x o teto fica em disco. Quem lê (orchestrator) olha o arquivo atual e, logo depois de uma rotação, também o `.1`.

## Variáveis de ambiente

| Variável                                    | Padrão                             | Observação                                                                             |
| ------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------- |
| `DINO_ENV`                                  | `production`                       | `development`, `test` ou `production`. Valor diferente (ou `TEST`) ⇒ o proxy não sobe. |
| `EGRESS_LISTEN_HOST` / `EGRESS_LISTEN_PORT` | `0.0.0.0` / `3128`                 | O container só fica nas redes `sandbox` e `egress`.                                    |
| `EGRESS_ALLOWED_PORTS`                      | `80,443`                           | Só aceita 80 e/ou 443. `443` sozinho desliga HTTP em :80.                              |
| `EGRESS_MAX_CONN`                           | `64`                               | Acima disso ⇒ `503`.                                                                   |
| `EGRESS_CONNECT_TIMEOUT_MS`                 | `5000`                             | Por tentativa de conexão.                                                              |
| `EGRESS_IDLE_TIMEOUT_MS`                    | `30000`                            | Túnel ou conexão parada é fechada.                                                     |
| `EGRESS_MAX_BYTES`                          | `104857600`                        | Teto de bytes por conexão/resposta.                                                    |
| `EGRESS_DNS_TIMEOUT_MS`                     | `3000`                             | Por família (A/AAAA).                                                                  |
| `EGRESS_MAX_HEADER_BYTES`                   | `65536`                            | Acima ⇒ `431`.                                                                         |
| `EGRESS_DENIAL_LOG`                         | `/var/egress-events/denials.jsonl` | Caminho do registro.                                                                   |
| `EGRESS_DENIAL_LOG_MAX_BYTES`               | `5242880`                          | Teto do registro antes da rotação para `.1` (4096..1073741824).                        |
| `EGRESS_TEST_ALLOW_CIDR`                    | _(inexistente)_                    | **Só** em `DINO_ENV=test` e **só** em `infra/docker-compose.test.yml`. Veja abaixo.    |

### `EGRESS_TEST_ALLOW_CIDR` (laboratório)

Libera um CIDR privado do laboratório como "público" para o proxy. Falha fechada: o proxy **não inicia** se a variável existir (mesmo vazia) com `DINO_ENV` diferente de `test`, se o CIDR for mais largo que `/24` (IPv4) ou `/120` (IPv6), se tiver bits fora do prefixo, se for IPv4-mapeado, ou se tocar `0/8`, `127/8`, `169.254/16`, `100.64/10`, `224/4`, `240/4`, `::1`, `fe80::/10`, `fd00:ec2::/32`.
No laboratório o valor é `172.31.80.8/29` (só o `fake-public`, não o IP do próprio proxy).

## Decisão: Node próprio em vez de Smokescreen

**Decisão: usar este proxy em Node (~800 linhas com comentários), não o Smokescreen.**

**Importante, para o review:** o "spike de até 4 h" do plano **não foi executado**. Não subi o Smokescreen nem medi nada com ele. A decisão abaixo é uma análise de requisitos, não um resultado de bancada. Se a Helena quiser o spike de verdade, ele cabe depois sem refazer o resto (o contrato é o mesmo: portas, `403` + cabeçalho, `denials.jsonl`).

Motivos:

1. **Uma política só.** O proxy usa o mesmo `classifyIp`/`isBlockedHostname`/`resolveAndCheck` de `@dino/shared` que a web e o orchestrator, com os 397 casos da matriz unitária. Com outro proxy, a lista de IPs proibidos viraria uma segunda fonte da verdade.
2. **Semântica de DNS combinada (7.1-5, D-12)** já está em `resolveAndCheck`: AAAA com SERVFAIL e A válido = permitido, um IP privado em qualquer família = negado, NXDOMAIN ≠ negação de política.
3. **Contrato do D-5** (registro `{ts, host, port, reason}` sem path/query, `403` + `X-Dino-Egress-Deny`, remoção de `X-Dino-Egress-*` do alvo) é escrito direto, sem adaptar a saída de um binário de terceiros.
4. **Regras do CIDR de laboratório** (recusa de iniciar, `DINO_ENV=test`) ficam testáveis em TypeScript.
5. Sem toolchain nova (Go) e sem imagem de terceiros para manter.

Custo assumido: o código de rede é nosso. Mitigação: 154 testes unitários, 33 de integração contra o laboratório real e o review da Helena. Limitação conhecida: `ws://` por `CONNECT :80` é negado (`wss://` funciona), porque `CONNECT` só vale para :443.

## Como rodar

```sh
pnpm --filter @dino/egress-proxy test      # unitários (sem Docker)
pnpm lab:up                                 # build do bundle + laboratório (precisa de Docker)
pnpm lab:smoke                              # aceite da W2 contra o laboratório
DINO_TEST_ONLINE=1 pnpm lab:up && DINO_TEST_ONLINE=1 pnpm lab:smoke   # inclui example.com:443 e 127.0.0.1.nip.io
pnpm lab:down
```

No macOS com Docker Desktop, o `docker` pode estar fora do `PATH`: `export PATH=$PATH:~/.docker/bin`.

Laboratório (`infra/docker-compose.test.yml`, `infra/ssrf-lab`): `fake-public` (`public.dino-lab.test`, `172.31.80.10`), `fake-internal` (`10.250.0.10`), `fake-metadata` (`169.254.169.254`), `lab-dns` (cenários `*.dino-lab.test`) e `probe` na rede `sandbox`. Contadores em `127.0.0.1:18101..18104` (`/__hits`, `/__reset`, `/__queries`), só no host.
O IP fixo `169.254.169.254` funcionou no Docker Desktop (Mac), sem precisar do alias de reserva.

O bundle é gerado no host (`pnpm infra:build`) e copiado pelo `Dockerfile`; a imagem não roda `pnpm`.
