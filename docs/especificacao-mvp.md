# Dino — Visão do Produto e Especificação do MVP

**Versão:** 0.1 — documento inicial de produto  
**Data:** 14 de dezembro de 2026  
**Objetivo:** orientar a validação, o desenvolvimento e o lançamento internacional do Dino.

---

## 1. Resumo executivo

O **Dino** é uma ferramenta de QA assistida por IA para pessoas que criam aplicações e SaaS usando ferramentas de *vibe coding*, como Lovable, Bolt, Replit, Cursor e Claude Code.

A proposta é simples:

> **You built your app with AI. Now let another agent try to break it before your users do.**

O usuário informa a URL de uma aplicação. O Dino executa testes automatizados em um navegador isolado, observa os fluxos que consegue acessar, registra evidências de falhas e produz um relatório compreensível. Para cada problema, pode gerar um prompt contextual para o usuário levar ao seu agente de programação e investigar/corrigir o defeito.

O produto não deve ser vendido como um substituto completo de QA profissional, auditoria de segurança ou validação de pagamentos. O posicionamento inicial é: **um primeiro controle de qualidade prático antes de lançar um aplicativo criado com IA**.

### Problema

Builders que usam ferramentas de IA conseguem construir interfaces e funcionalidades rapidamente, mas frequentemente não têm experiência em:
- planejar casos de teste;
- testar os fluxos como um usuário real;
- identificar problemas de responsividade e navegação;
- interpretar erros do navegador;
- transformar um bug observado em uma instrução clara para o agente de programação.

### Público inicial

- Indie hackers e makers.
- Pessoas que criam SaaS com Lovable, Bolt, Replit, Cursor ou Claude Code.
- Founders técnicos e não técnicos em fase de pré-lançamento.
- Freelancers que entregam MVPs e pequenos produtos web.

### Posicionamento

Não vender como “mais um testador de sites com IA”. Vender como **QA para quem constrói produtos com IA e precisa descobrir o que está quebrado antes de divulgar o app**.

---

## 2. Objetivos e não objetivos do MVP

### Objetivos

1. Permitir que alguém inicie um diagnóstico informando uma URL.
2. Executar uma bateria pequena e consistente de verificações automatizadas.
3. Registrar falhas com evidências reproduzíveis.
4. Classificar achados por severidade e confiança.
5. Explicar os problemas em linguagem simples.
6. Gerar prompts úteis para investigar e corrigir os problemas com ferramentas como Claude Code ou Cursor.
7. Exibir o progresso e o relatório em um dashboard simples.
8. Validar se o público usa o produto e se existe disposição real para pagar.

### Não objetivos do MVP

- Garantir que um aplicativo esteja livre de bugs.
- Fazer auditoria completa de segurança ou pentest.
- Certificar conformidade, privacidade ou acessibilidade.
- Validar a lógica interna do backend sem integração ou instrumentação.
- Confirmar pagamentos reais ou movimentar dinheiro.
- Corrigir código automaticamente no repositório.
- Suportar qualquer aplicação complexa ou fluxo sem limites.
- Substituir uma equipe profissional de QA.

---

## 3. Experiência principal do usuário

### Fluxo de ponta a ponta

1. O usuário cria uma conta ou entra no produto.
2. Informa a URL pública da aplicação que tem autorização para testar.
3. O Dino valida a URL e explica o escopo do teste.
4. O usuário escolhe um perfil de teste simples ou aceita a configuração padrão.
5. O sistema cria uma execução isolada do navegador.
6. O agente visita a aplicação, identifica páginas e elementos interativos dentro de limites definidos.
7. O motor executa verificações determinísticas e cenários suportados.
8. O sistema registra screenshots, mensagens de console, falhas de rede e resultados.
9. A camada de IA resume e classifica as evidências, sem inventar causas.
10. O usuário acompanha os resultados no dashboard.
11. O usuário abre cada achado, vê evidências e copia um prompt de correção.
12. O usuário pode executar um novo diagnóstico depois de corrigir o app.

### Estados de uma execução

- `queued`: aguardando execução.
- `validating`: validando URL e escopo.
- `running`: testes em andamento.
- `analyzing`: análise dos resultados.
- `completed`: relatório concluído.
- `failed`: execução falhou tecnicamente.
- `cancelled`: execução cancelada.

A interface deve diferenciar “o teste falhou” de “o sistema não conseguiu testar”. Uma falha de infraestrutura não pode ser apresentada como bug do aplicativo.

---

## 4. Escopo funcional do MVP

### 4.1 Teste de navegação

Verificações:
- A URL inicial carrega.
- Links internos acessíveis levam a destinos válidos.
- Páginas retornam erros HTTP relevantes.
- Existem links quebrados ou destinos inexistentes.
- Há erros visíveis durante a navegação.

Limites:
- Restringir a profundidade e quantidade de páginas.
- Evitar seguir links externos indiscriminadamente.
- Não enviar formulários nem executar ações destrutivas durante a descoberta.

### 4.2 Cadastro e login

Verificações possíveis:
- Identificar páginas e formulários de autenticação.
- Verificar campos obrigatórios e validações visíveis.
- Testar o fluxo quando o usuário fornece credenciais de teste autorizadas.
- Verificar se o fluxo chega ao estado esperado, quando esse estado puder ser observado.

Requisitos:
- Credenciais devem ser opcionais e nunca solicitadas para contas pessoais ou de produção.
- Preferir contas descartáveis ou ambientes de staging.
- Segredos devem ser protegidos, não aparecer em logs e ser eliminados conforme política de retenção definida.
- Sem credenciais, o sistema deve indicar “não testado por exigir autenticação”, não “aprovado”.

### 4.3 Formulários

Verificações:
- Campos obrigatórios e mensagens de validação visíveis.
- Formatos claramente inválidos, quando seguros de testar.
- Comportamento do botão de envio.
- Feedback de sucesso ou erro.
- Mudanças visíveis após o envio.

O Dino não deve enviar dados reais, realizar compras ou criar registros irreversíveis. Usar dados sintéticos e ambientes de teste sempre que possível.

### 4.4 Responsividade

Executar verificações em dimensões predefinidas, por exemplo:
- viewport desktop;
- viewport tablet;
- viewport mobile.

Observar:
- overflow horizontal;
- conteúdo cortado;
- elementos sobrepostos;
- botões ou campos fora da área visível;
- menus que não podem ser acessados;
- diferenças visuais que indiquem quebra do layout.

Uma captura de tela isolada não prova que toda a experiência mobile está correta. Os achados devem incluir viewport e evidência.

### 4.5 Experiência de usuário

Verificações heurísticas e observáveis:
- botões sem resposta observável;
- links sem destino;
- telas vazias inesperadas;
- mensagens de erro pouco claras;
- ausência de feedback após uma ação;
- elementos interativos difíceis de alcançar.

A IA deve distinguir defeito confirmado de possível melhoria de UX. Não classificar preferência estética como bug crítico.

### 4.6 Erros técnicos visíveis

Coletar, quando disponível:
- erros JavaScript do console;
- exceções não tratadas;
- requisições com falha;
- respostas HTTP de erro;
- recursos que não carregam.

Não exibir tokens, cookies, dados pessoais ou conteúdo sensível nas evidências. Redigir ou omitir informações sensíveis.

---

## 5. Relatório de diagnóstico

O relatório deve ser útil para uma pessoa sem experiência formal em QA.

### Resumo

- URL testada.
- Data e duração da execução.
- Perfil de teste e viewports utilizados.
- Quantidade de verificações executadas.
- Achados por severidade.
- Verificações não executadas e motivo.
- Limitações relevantes.

### Severidade sugerida

- **Critical:** fluxo essencial claramente bloqueado, com evidência forte.
- **High:** funcionalidade importante falha ou apresenta comportamento incorreto reproduzível.
- **Medium:** problema relevante, mas com alternativa ou impacto limitado.
- **Low:** problema menor de interface, conteúdo ou comportamento.
- **Info:** observação que não representa necessariamente um defeito.

A severidade deve considerar impacto e evidência. A IA pode sugerir classificação, mas regras determinísticas e revisão do resultado devem reduzir falsos positivos.

### Estrutura de cada achado

- Título curto.
- Severidade.
- Confiança da detecção.
- O que foi testado.
- Resultado esperado.
- Resultado observado.
- Passos para reproduzir.
- Screenshot ou evidência técnica.
- URL/página afetada.
- Recomendação.
- Prompt de investigação/correção.
- Estado: novo, resolvido, ignorado ou não confirmado.

### Prompts de correção

Os prompts devem:
- incluir somente fatos observados;
- solicitar reprodução e investigação da causa;
- indicar o comportamento esperado;
- pedir uma correção limitada ao problema;
- pedir teste de regressão;
- alertar para não modificar funcionalidades não relacionadas.

Não afirmar uma causa raiz se ela não foi comprovada.

---

## 6. Arquitetura técnica proposta

### Stack definida

| Camada | Tecnologia |
|---|---|
| Framework full-stack | Next.js |
| Linguagem | TypeScript |
| UI | shadcn/ui |
| Estilização | Tailwind CSS |
| Banco de dados | Supabase / PostgreSQL |
| Autenticação | Supabase Auth |
| Automação de navegador | Playwright |
| Análise por IA | Claude API, inicialmente |
| Execução assíncrona | Worker separado; fila conforme volume |
| Arquivos e screenshots | Supabase Storage ou storage S3 compatível |
| Pagamentos | Stripe, após validação comercial |
| Deploy web | Plataforma compatível com Next.js |
| Deploy do worker | Serviço/container separado com Playwright |

### Observação importante sobre execução

Não executar sessões Playwright longas dentro de uma função serverless comum sem verificar limites de tempo, memória e execução. O motor de navegador deve rodar em um worker/container isolado, com limites de CPU, memória, duração e concorrência.

### Visão dos componentes

1. **Web app (Next.js):** autenticação, formulário de nova análise, dashboard, relatório e configurações.
2. **API:** valida entrada, autoriza o usuário, cria execução e consulta estado.
3. **Database (Supabase):** usuários, projetos, execuções, testes, achados e metadados.
4. **Worker Playwright:** abre navegador isolado, executa cenários e coleta evidências.
5. **Analysis service:** resume resultados e gera explicações/prompts com IA.
6. **Storage:** screenshots e artefatos com acesso privado e URLs temporárias.
7. **Billing:** planos, limites e consumo, quando o modelo comercial estiver validado.

### Fluxo técnico

```mermaid
flowchart TD
    A[Usuário informa URL] --> B[Next.js valida solicitação]
    B --> C[Supabase cria execução]
    C --> D[Fila de tarefas]
    D --> E[Worker isolado com Playwright]
    E --> F[Descoberta limitada de páginas]
    F --> G[Execução de testes]
    G --> H[Coleta de evidências]
    H --> I[Storage privado]
    H --> J[Análise com Claude]
    J --> K[Achados e prompts]
    K --> L[Supabase atualiza relatório]
    L --> M[Dashboard Next.js]
```

---

## 7. Modelo de dados inicial

Esboço conceitual para PostgreSQL/Supabase. Ajustar nomes, tipos, índices e políticas durante a implementação.

### `profiles`
- `id` — UUID, referência a `auth.users`.
- `display_name` — texto opcional.
- `created_at` — timestamp.

### `projects`
- `id` — UUID.
- `user_id` — UUID, proprietário.
- `name` — texto.
- `base_url` — URL validada.
- `created_at` — timestamp.
- `updated_at` — timestamp.

### `scans`
- `id` — UUID.
- `project_id` — UUID.
- `user_id` — UUID.
- `status` — estado da execução.
- `started_at` — timestamp opcional.
- `finished_at` — timestamp opcional.
- `config` — JSONB com perfil e viewports.
- `summary` — JSONB ou campos estruturados.
- `error_message` — texto sanitizado opcional.
- `created_at` — timestamp.

### `test_cases`
- `id` — UUID.
- `scan_id` — UUID.
- `category` — navegação, autenticação, formulário, responsividade, UX ou console/rede.
- `name` — texto.
- `status` — passed, failed, skipped ou inconclusive.
- `expected` — texto.
- `observed` — texto.
- `evidence` — JSONB sanitizado.
- `created_at` — timestamp.

### `findings`
- `id` — UUID.
- `scan_id` — UUID.
- `test_case_id` — UUID opcional.
- `title` — texto.
- `description` — texto.
- `severity` — critical, high, medium, low ou info.
- `confidence` — valor numérico limitado entre 0 e 1.
- `steps_to_reproduce` — JSONB.
- `evidence_refs` — JSONB com referências privadas.
- `recommendation` — texto.
- `fix_prompt` — texto.
- `status` — new, resolved, ignored ou unconfirmed.
- `created_at` — timestamp.

### `scan_artifacts`
- `id` — UUID.
- `scan_id` — UUID.
- `storage_path` — caminho privado.
- `artifact_type` — screenshot, trace ou outro tipo permitido.
- `metadata` — JSONB sanitizado.
- `created_at` — timestamp.

### Segurança do banco

- Ativar Row Level Security (RLS) em todas as tabelas acessíveis pelo cliente.
- Restringir leitura e escrita ao proprietário do projeto/execução.
- Nunca expor a service-role key no frontend.
- Validar propriedade no servidor em todas as operações.
- Usar URLs assinadas e com expiração para artefatos privados.
- Não guardar credenciais de teste em texto puro nas tabelas comuns.

---

## 8. Segurança e uso responsável

Esta é uma parte central do produto, não uma melhoria futura.

### Autorização

O usuário deve confirmar que possui a aplicação ou autorização explícita para testá-la. O produto deve proibir testes em domínios de terceiros sem permissão.

### Proteção contra SSRF e acesso interno

A URL submetida é entrada não confiável. Implementar:
- aceitar somente protocolos permitidos, preferencialmente HTTPS;
- bloquear localhost, loopback, IPs privados, link-local e destinos reservados;
- validar DNS e endereço resolvido;
- revalidar redirecionamentos;
- impedir que a navegação alcance metadata endpoints e serviços internos;
- restringir portas e esquemas;
- aplicar limites de páginas, requisições, profundidade e duração;
- controlar downloads e tipos de arquivo;
- executar o browser em ambiente isolado, sem acesso à rede interna.

Uma validação simples da string da URL não é suficiente. A proteção deve ocorrer também na camada de rede/worker.

### Proteção de dados

- Usar dados sintéticos.
- Não coletar mais conteúdo do que o necessário.
- Redigir tokens, cookies, e-mails e dados pessoais de screenshots/logs quando possível.
- Definir retenção e exclusão de evidências.
- Não enviar conteúdo sensível à IA sem necessidade e sem controles.
- Manter credenciais fora de logs e prompts.
- Fornecer ao usuário controle para excluir projetos e relatórios.

### Limites de ação

No MVP:
- não executar pagamentos reais;
- não enviar mensagens reais;
- não apagar ou alterar dados de produção;
- não realizar ações irreversíveis;
- não tentar contornar autenticação ou controles de acesso;
- interromper o teste quando houver risco de impacto no sistema.

### Transparência

Cada relatório deve informar o que foi testado, o que não foi testado e as limitações. “Nenhum problema encontrado” significa apenas que nenhum problema foi identificado nos testes executados.

---

## 9. Interface e páginas

A interface deve ser moderna, simples e voltada a builders. A biblioteca visual escolhida é **shadcn/ui**, com componentes acessíveis e customização de tema.

### Páginas previstas

1. **Landing page**
   - proposta de valor;
   - demonstração curta;
   - exemplos de relatórios;
   - CTA para testar um app;
   - preços, quando definidos.

2. **Autenticação**
   - cadastro;
   - login;
   - recuperação de acesso.

3. **Dashboard**
   - projetos;
   - últimas análises;
   - resumo de achados;
   - botão para nova análise.

4. **Nova análise**
   - URL;
   - confirmação de autorização;
   - configuração básica;
   - explicação do que será testado.

5. **Execução**
   - progresso;
   - categorias em andamento;
   - indicação de testes ignorados ou bloqueados.

6. **Relatório**
   - resumo;
   - filtros por severidade/categoria;
   - lista de achados;
   - screenshots;
   - passos de reprodução;
   - prompt copiável.

7. **Configurações**
   - perfil;
   - projetos;
   - dados e exclusão;
   - plano e consumo, quando houver billing.

### Diretrizes de UX

- Priorizar linguagem simples em inglês na interface inicial.
- Mostrar evidência antes de uma explicação extensa.
- Diferenciar bug confirmado, suspeita e recomendação.
- Não usar pontuação de “pronto para produção” como garantia.
- Tornar os limites e itens não testados visíveis.
- Projetar para desktop e mobile.

---

## 10. Modelo comercial — hipótese inicial

Preços a validar, não decisões finais:

| Plano | Preço hipotético | Limite inicial |
|---|---:|---|
| Free | US$ 0 | 1 diagnóstico limitado |
| Starter | US$ 9 | 5 diagnósticos |
| Pro | US$ 19/mês | 25 diagnósticos |
| Builder | US$ 39/mês | 75 diagnósticos |

Os limites precisam ser ajustados conforme o custo real por execução, duração do browser, armazenamento e uso da API de IA.

### Métricas comerciais

- visitantes da landing page;
- taxa de início de análise;
- taxa de conclusão;
- percentual de relatórios com achados úteis;
- usuários que retornam após corrigir o app;
- conversão de teste gratuito para pago;
- custo médio por diagnóstico;
- margem bruta por plano;
- cancelamentos e motivo.

Não investir pesado em anúncios antes de observar uso recorrente e disposição para pagar.

---

## 11. Validação antes de ampliar o desenvolvimento

Metas iniciais de validação, não previsões:

- conversar com 10–15 builders do público-alvo;
- obter autorização para testar aplicações reais;
- conseguir 30 usuários experimentais;
- observar pelo menos 10 usuários usando um relatório para investigar/corrigir um problema;
- buscar os primeiros 3 clientes pagantes;
- medir custo e duração de cada execução.

### Perguntas para entrevistas

1. Como você testa seu app antes de lançar?
2. Qual foi o último bug que passou despercebido?
3. O que você usa atualmente para testar?
4. Quanto tempo gasta verificando um novo fluxo?
5. Um relatório com evidências e prompts de correção resolveria um problema real?
6. Você pagaria por isso? Quanto e com que frequência?
7. O que faria você confiar ou desconfiar do resultado?

A validação deve buscar comportamento real, não apenas elogios à ideia.

---

## 12. Plano de execução em quatro semanas

### Semana 1 — Fundamentos do motor
- criar projeto Next.js com TypeScript;
- configurar Tailwind e shadcn/ui;
- configurar Supabase Auth, PostgreSQL e RLS;
- criar entidades de projeto e execução;
- implementar validação segura de URL;
- preparar worker isolado com Playwright;
- executar primeira navegação e salvar evidências.

**Entrega:** uma URL autorizada pode ser testada por um worker isolado e gerar evidências básicas.

### Semana 2 — Testes e análise
- implementar descoberta limitada de páginas;
- implementar verificações de navegação;
- detectar erros de console e rede;
- implementar verificações básicas de formulários;
- capturar screenshots em viewports predefinidos;
- persistir resultados;
- criar análise estruturada com Claude;
- gerar achados e prompts baseados em evidências.

**Entrega:** primeira versão de relatório com achados reproduzíveis.

### Semana 3 — Aplicação utilizável
- dashboard;
- fluxo de nova análise;
- tela de progresso;
- página de relatório;
- filtros;
- screenshots;
- copiar prompt;
- histórico;
- estados de erro e execução inconclusiva.

**Entrega:** usuário consegue criar conta, executar teste e consultar relatório.

### Semana 4 — Robustez e lançamento controlado
- testes internos e de segurança;
- proteção contra SSRF e abuso;
- limites de execução e concorrência;
- política de retenção;
- controle de custos;
- onboarding;
- landing page em inglês, espanhol e português;
- piloto com builders autorizados;
- corrigir falsos positivos e problemas de UX.

**Entrega:** beta privado pronto para validação externa.

O cronograma depende de escopo, experiência de implementação e infraestrutura. Segurança e isolamento não devem ser cortados para cumprir prazo.

---

## 13. Estratégia de lançamento internacional

### Idioma

- Produto e landing page em inglês (padrão), espanhol e português do Brasil, com idioma detectado por escolha salva, país e navegador, e seletor sempre visível (decisão do dono, 15/12/2026; plano em `docs/planos/i18n.md`).
- E-mails do Supabase Auth e de aprovação manual continuam em inglês no beta.
- Documentação interna pode permanecer em português.
- Mensagens de erro e relatórios devem ter linguagem clara e consistente.

### Canais para testar

- comunidades de Lovable, Cursor, Replit e indie hackers;
- Reddit, respeitando as regras de cada comunidade;
- X;
- Product Hunt, quando houver demonstração confiável;
- vídeos curtos de demonstração sem depender de aparecer em câmera;
- contato direto com builders que aceitem participar do beta.

### Conteúdo de demonstração

Mostrar:
1. um app de demonstração autorizado;
2. o Dino executando um cenário;
3. uma falha real observada;
4. a evidência;
5. o prompt gerado;
6. o teste repetido após a correção.

Não fabricar bugs ou resultados para fins promocionais.

---

## 14. Riscos e decisões em aberto

### Riscos principais

- falsos positivos da análise por IA;
- testes frágeis em interfaces dinâmicas;
- custo elevado de execução do navegador;
- aplicações que exigem autenticação;
- ações que alteram dados reais;
- riscos de SSRF e acesso a redes internas;
- dificuldade de descobrir automaticamente os fluxos corretos;
- usuários interpretarem o relatório como certificação de segurança ou garantia de lançamento.

### Decisões ainda abertas

1. **Acesso a apps:** começar com apps públicos e adicionar credenciais de teste autorizadas em seguida, ou suportar ambos desde o início.
2. **Foco de plataforma:** começar com exemplos e templates de Lovable + Supabase, mantendo compatibilidade geral com aplicações web.
3. **Autonomia:** iniciar com cenários e regras controladas; evoluir para exploração mais autônoma após medir confiabilidade.
4. **Fila:** escolher tecnologia conforme infraestrutura e carga esperada.
5. **Retenção:** definir por quanto tempo screenshots e traces ficam armazenados.
6. **Billing:** integrar Stripe somente quando preço, custo e limites estiverem mais claros.

### Recomendação inicial

- Aceitar aplicações web públicas autorizadas no primeiro fluxo.
- Desenhar a arquitetura para suportar contas de teste, mas não armazenar credenciais até existir uma implementação segura.
- Manter o produto independente da ferramenta usada para construir o app.
- Usar Lovable + Supabase como um perfil de demonstração inicial, não como limitação técnica.
- Começar com testes semiautônomos e reproduzíveis.
- Adicionar exploração autônoma gradualmente, com limites e evidências.

---

## 15. Definição de pronto do MVP

O MVP estará pronto para um beta controlado quando:

- [ ] Um usuário consegue criar conta e entrar.
- [ ] Um usuário consegue cadastrar uma URL autorizada.
- [ ] URLs perigosas ou destinos internos são bloqueados.
- [ ] Uma execução roda em worker isolado.
- [ ] O sistema testa navegação e coleta erros visíveis.
- [ ] O sistema executa verificações básicas de formulários sem ações destrutivas.
- [ ] O sistema realiza verificações visuais em viewports definidos.
- [ ] Screenshots e logs são armazenados de forma privada e sanitizada.
- [ ] O relatório distingue falhas, testes ignorados e resultados inconclusivos.
- [ ] Achados incluem evidências e passos de reprodução.
- [ ] Prompts de correção são baseados nos achados observados.
- [ ] O usuário só acessa seus próprios projetos e relatórios.
- [ ] O usuário consegue excluir seus dados.
- [ ] Limites de duração, páginas e recursos estão ativos.
- [ ] O produto informa claramente que não garante ausência de bugs nem segurança completa.

---

## 16. Instrução para o agente de desenvolvimento

Ao implementar o Dino com Claude Code ou outro agente de programação:

1. Leia este documento inteiro antes de alterar arquivos.
2. Não implemente todas as funcionalidades de uma vez.
3. Comece pela fundação: Next.js, TypeScript, shadcn/ui, Supabase e estrutura do worker Playwright.
4. Proponha a arquitetura de pastas e o esquema inicial do banco antes de criar muitas telas.
5. Implemente migrations e políticas RLS explicitamente.
6. Nunca exponha chaves privadas no cliente.
7. Trate toda URL e conteúdo externo como entrada não confiável.
8. Não permita que o worker alcance redes internas ou serviços de metadata.
9. Separe resultados observados de interpretações da IA.
10. Não invente evidências, causas-raiz ou resultados.
11. Escreva testes para as regras de segurança e para os fluxos críticos.
12. Entregue em etapas pequenas, com resumo dos arquivos alterados, testes executados e limitações conhecidas.

**Primeira tarefa sugerida:** produzir o plano técnico detalhado da Semana 1, incluindo estrutura de diretórios, variáveis de ambiente necessárias (sem valores secretos), migrations iniciais do Supabase, políticas RLS e desenho do worker Playwright isolado. Só depois iniciar a implementação.
