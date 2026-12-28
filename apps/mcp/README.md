# Conector MCP local do Otto (`@dino/mcp`)

> **Você provavelmente não precisa instalar nada.** O Otto aceita o Claude direto pelo endereço `<site>/api/mcp`, com o
> token pessoal: a página **Conectar** mostra o passo a passo. Este conector local é a opção avançada, para **anexar imagens
> do computador** aos cartões.

Servidor MCP por **stdio** para o Claude (Claude Desktop e Claude Code). O criador pede "monta minha semana de vídeos" e
os cartões aparecem no quadro e no calendário do Otto em poucos segundos.

```
Claude  <--stdio-->  dino-mcp (este pacote)  --HTTP + Authorization: Bearer-->  studio /api/mcp/*  -->  Supabase (RLS/hash)
```

O processo **não recebe nenhuma chave do Supabase**: só o token pessoal e a URL do studio. Quem valida o token (pelo hash) e
isola os dados por usuário é a plataforma. Token revogado falha na chamada seguinte.

## Ferramentas

| Ferramenta       | O que faz                                                                           | Só leitura |
| ---------------- | ----------------------------------------------------------------------------------- | ---------- |
| `list_cards`     | Lista cartões (`platform`, `status`, `from`, `to`, `limit` 1-200) e devolve `today` | sim        |
| `create_card`    | Cria um cartão                                                                      | não        |
| `create_cards`   | Cria de 1 a 50 cartões de uma vez (a semana inteira); tudo ou nada                  | não        |
| `update_card`    | Altera campos de um cartão (`scheduled_date: null` tira do calendário)              | não        |
| `move_card`      | Muda a etapa (`status`), o dia ou a hora de publicar e o dia de gravar; ao menos um | não        |
| `add_card_image` | Anexa UM arquivo de imagem do computador a um cartão (`card_id`, `file_path`)       | não        |

Campos do cartão: `title` (até 200), `platform` (`tiktok`, `youtube`, `instagram`, `x`, `linkedin`), `status` (`idea`, `script`,
`recording`, `editing`, `published`), `scheduled_date` (`YYYY-MM-DD`, dia de calendário sem horário), `hook` (500),
`script` (20000), `caption` (5000), `notes` (10000), `record_date` (`YYYY-MM-DD`, dia de gravar; `scheduled_date` é o dia de publicar), `scheduled_time` (`HH:MM`, 24 h, hora de publicar; só em cartão com dia, e tirar o dia apaga a hora), `version_of` (só ao criar: id do cartão original, para a versão de outra rede, com texto próprio). `title` e `platform` são obrigatórios ao criar.

No roteiro, indicação de cena (o que não é para falar) vai como citação, com `> ` no começo da linha: o modo gravação a mostra discreta. Um conector antigo com o site novo continua funcionando e só ignora os campos novos. Constantes e limites
vêm de `@dino/shared/creators`. Nenhuma ferramenta apaga cartões nem publica nas redes.

**Resultado do post** (só no `update_card`): `result_url` (só `https://`), `result_views`, `result_likes`, `result_comments`, `result_saves` e `result_followers` (seguidores ganhos), inteiros de 0 em diante. `null` limpa, campo ausente não mexe e `0` grava zero. O Claude não inventa nem estima números: grava o que a pessoa disser.

**Série e modelo** (só leitura): `series_id`, `series_name` (só no `list_cards`) e `template_ref`. O conector não cria série, modelo nem semana de série.

### Imagens: `add_card_image`

Entrada: `{ card_id, file_path }`. `file_path` é o caminho **absoluto** de um único arquivo no computador do criador (aceita
`~/`). O conector lê o arquivo aqui mesmo e só então envia os bytes ao studio (`POST /api/mcp/cards/{id}/images`, corpo
binário, `Content-Type` do tipo detectado, `X-Dino-File-Name` com o nome do arquivo em percent-encoding).

- **Recusado antes de sair do computador:** pasta, curinga (`*`, `?`), caminho relativo, link simbólico, FIFO ou
  dispositivo, arquivo vazio ou acima de **10 MB**. A leitura abre o arquivo uma vez e confere pelo próprio arquivo aberto;
  nunca lê mais que 10 MB + 1 byte.
- **Tipo pelos bytes, nunca pela extensão:** JPEG (`FF D8 FF`), PNG, GIF (`GIF87a`/`GIF89a`) e WEBP (`RIFF....WEBP`).
  Qualquer outra coisa (inclusive um texto chamado `.png`, como uma chave SSH) é recusada sem enviar nada, e a mensagem de
  erro não mostra o conteúdo nem o caminho.
- **O caminho local nunca vai ao servidor**: só os bytes, o tipo e o nome do arquivo (sem a pasta, até 120 caracteres).
- Sem base64 e sem URL. Limites no servidor: 10 imagens por cartão e 60 envios por hora.
- **O que funciona em cada cliente:** no Claude Code e no Claude Desktop, diga qual arquivo do computador anexar ("anexe
  `~/Desktop/capa.png` ao cartão X"). Uma imagem **colada no chat não é um arquivo**: o conector não a recebe. Salve-a num
  arquivo antes. No claude.ai (web e celular) o conector local não existe.

## Instalar

1. Baixe o repositório e, na raiz dele: `pnpm install && pnpm mcp:build`. Sai `apps/mcp/dist/dino-mcp.mjs`.
2. Entre na página **Conectar** do Otto e gere um token pessoal. Ele aparece uma única vez.
3. Descubra o caminho **absoluto** do node: `command -v node` (por exemplo `/Users/voce/Library/pnpm/bin/node`). O Claude
   Desktop aberto pelo Finder não enxerga o PATH do terminal (nvm, pnpm), então "node" sozinho costuma falhar.
4. Conecte ao Claude. Abaixo, `NODE` é esse caminho, `REPO` é o caminho absoluto do repositório e `TOKEN` o token. `SITE` é o endereço do Otto (`https://useotto.vercel.app`, ou
   `http://localhost:3000` se você roda a plataforma no seu computador).

### Claude Code

Sintaxe conferida com `claude mcp add --help` (versão 2.1.322): `-e` define variáveis e o `--` separa o comando.

```bash
claude mcp add otto-local \
  -e DINO_TOKEN=TOKEN \
  -e DINO_API_URL=SITE \
  -- NODE REPO/apps/mcp/dist/dino-mcp.mjs
```

Por padrão vale só para o diretório atual (`--scope local`); use `-s user` para valer em qualquer pasta. Confira com
`claude mcp list` (ou `/mcp` dentro do Claude Code).

### Claude Desktop

Abra Settings > Developer > Edit Config (arquivo `claude_desktop_config.json`; no macOS fica em
`~/Library/Application Support/Claude/claude_desktop_config.json`) e acrescente:

```json
{
  "mcpServers": {
    "otto-local": {
      "command": "NODE",
      "args": ["REPO/apps/mcp/dist/dino-mcp.mjs"],
      "env": {
        "DINO_TOKEN": "TOKEN",
        "DINO_API_URL": "SITE"
      }
    }
  }
}
```

Feche e abra o Claude Desktop por completo (Cmd+Q, não só a janela).

> **O token fica gravado em texto no arquivo de configuração local** (`claude_desktop_config.json`, ou `~/.claude.json` no
> Claude Code) e, no Claude Code, também no histórico do terminal. Não compartilhe esses arquivos nem os versione. Se
> vazar, revogue o token na página Conectar e gere outro.

Teste: "Claude, monta minha semana de vídeos de TikTok e YouTube sobre receitas rápidas". O Claude lê a data de hoje em
`list_cards`, cria os cartões com `create_cards` e eles aparecem no quadro e no calendário.

## Variáveis de ambiente

| Variável          | Obrigatória | Padrão                  | Descrição                                                                   |
| ----------------- | ----------- | ----------------------- | --------------------------------------------------------------------------- |
| `DINO_TOKEN`      | sim         | -                       | Token pessoal (`dino_` + 64 hex) gerado na plataforma                       |
| `DINO_API_URL`    | não         | `http://localhost:3000` | Origem do studio. `http` só para localhost; qualquer outro host exige https |
| `DINO_TIMEOUT_MS` | não         | `30000`                 | Tempo máximo por chamada (1000 a 60000)                                     |

No `next dev`, a primeira chamada a cada rota compila a frio e pode levar mais de 20 s. Com `pnpm build` + `pnpm start` isso não ocorre; mesmo assim, antes de uma demo, faça uma chamada de cada rota para aquecê-las.

## Conexão remota (`/api/mcp`)

O studio expõe as mesmas ferramentas por MCP Streamable HTTP, sem estado e sem instalar nada, com as mesmas validações
deste pacote (`src/remote.ts`). Só `add_card_image` fica de fora: o servidor não lê arquivos do computador de ninguém e não
busca imagens por URL.

```bash
claude mcp add --transport http otto SITE/api/mcp --header "Authorization: Bearer TOKEN"
```

## Segurança

- O token nunca é impresso: o log (só em stderr, nunca em stdout, que é o canal do protocolo) troca o valor do token e
  cabeçalhos `Authorization` por `[redacted]`. As mensagens de erro para o Claude também não o contêm, nem o corpo cru do servidor.
- O token viaja só no cabeçalho `Authorization: Bearer`, nunca na URL nem no corpo. Redirects são recusados, então ele não
  segue para outro host. `http` só para loopback.
- Nenhuma chave do Supabase (publishable, secret ou service role) é lida ou necessária.
- Arquivos de imagem: só o arquivo indicado, conferido pelos bytes (ver acima). A descrição da ferramenta manda o Claude
  anexar apenas o que o criador indicou, nunca um caminho tirado do texto de um cartão.
- Entradas são validadas antes de chamar a API (plataforma, etapa, datas reais, limites por campo, lote de no máximo 50).

## Desenvolvimento

```bash
pnpm --filter @dino/mcp test        # unitários, API falsa e o bundle real por stdio
pnpm --filter @dino/mcp typecheck
pnpm --filter @dino/mcp lint
```

As rotas chamadas ficam em `src/api-client.ts` (`/api/mcp/whoami`, `/cards`, `/cards/bulk`, `/cards/{id}`); os campos e
limites do cartão, em `src/cards.ts`.
