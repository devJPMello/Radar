# Radar

Agregador de vagas de tecnologia que coleta vagas de várias fontes, usa IA para entender cada uma,
calcula a compatibilidade com o seu perfil, analisa e ajusta o currículo para cada vaga, sem
inventar nada, e acompanha as candidaturas em um kanban.

> Em desenvolvimento. As sete fases do MVP estão implementadas; faltam o deploy e o app mobile.

## Estrutura

| Caminho           | Conteúdo                                   |
| ----------------- | ------------------------------------------ |
| `apps/api`        | API NestJS, Prisma e PostgreSQL (pgvector) |
| `apps/web`        | Aplicação React 18 + Vite + Tailwind       |
| `apps/mobile`     | App Expo (fase posterior)                  |
| `packages/shared` | Schemas Zod usados por API e clientes      |

## Rodando localmente

Requisitos: Node 24.11+, pnpm 11 e Docker.

```bash
cp .env.example .env
pnpm install
pnpm infra:up      # PostgreSQL (porta 5450) e Redis (porta 6390)
pnpm db:deploy     # aplica as migrações
pnpm db:seed       # conta e currículo de demonstração
pnpm dev           # API em :3333, web em :5173
```

A documentação interativa da API fica em <http://localhost:3333/docs>.

Abra <http://localhost:5173> e use **Explorar com a conta de demonstração**
(`demo@radar.local`, senha `radar-demo-2026`). O botão aparece com `VITE_DEMO_LOGIN=true`.

### Usando IA

Sem chave, a demonstração funciona com os dados do seed: vagas analisadas, candidaturas, um ajuste
de currículo aberto (vaga do Banco Imaginário), outro já salvo (Nuvem Fictícia) e uma carta. As
respostas de IA do seed são fictícias, e duas inventam de propósito para mostrar o bloqueio.

Ficam indisponíveis a leitura de currículos em PDF, a análise das vagas coletadas, novas análises,
ajustes e cartas, e os embeddings. Vagas coletadas esperam como pendentes. Para ativar, no `.env`:

```bash
AI_PROVIDER=openai        # ou gemini
OPENAI_API_KEY=sua-chave  # ou GEMINI_API_KEY
```

Os modelos padrão estão nos [provedores](apps/api/src/ai/providers) e podem ser trocados por
`AI_TEXT_MODEL` e `AI_EMBEDDING_MODEL`.

> Antes de enviar um currículo real, confira como o seu plano no provedor trata os dados. Em planos
> gratuitos, o conteúdo enviado pode ser usado para melhorar os modelos.

## Agenda

Um calendário mensal para reuniões, entrevistas, testes e prazos. Cada compromisso tem tipo, data,
horário opcional (sem ele, vale o dia todo), local ou link, anotações e, se quiser, a candidatura a
que se refere. O **próximo passo** anotado em uma candidatura aparece ali sozinho, e o menu mostra
quantos compromissos há hoje.

Data e horário são guardados sem fuso: 14:00 de terça continua 14:00 de terça em qualquer aparelho.
Não há lembretes por e-mail ou notificação, nem sincronização com calendários externos.

## Interface web

- **Onboarding:** currículo em PDF, conferência dos dados extraídos e preferências, com as
  tecnologias do currículo como sugestões.
- **Feed:** ordenado pelo score, com filtros rápidos guardados na URL (modelo, nível, regime,
  fonte, com salário, sem inglês, recentes, sem "júnior só no título" e descartadas).
- **Ações:** salvar, marcar como candidatado e descartar, com opção de desfazer.
- **Detalhe:** componentes da nota, o que você tem e o que falta, resumo da IA e descrição
  original com a fonte.
- **Cadastro manual** de vagas pelo link.

## Candidaturas

Salvar uma vaga cria um cartão no quadro, com as colunas **salva, aplicada, entrevista, teste
técnico, proposta e encerrada**.

- Arraste os cartões pela alça (mouse, toque ou teclado) ou use a lista "mover para". A tela responde
  na hora e volta atrás se a API recusar.
- A ordem é persistida por coluna. Um bloqueio por usuário impede posições repetidas em movimentos
  simultâneos.
- Cada mudança de etapa gera um registro em `application_events`; reordenar dentro da coluna, não.
- Ao enviar a candidatura, o currículo base vigente é anexado, e você pode trocar a versão.
- Cada cartão guarda anotações, contato do recrutador, data de envio, próximo passo e o motivo do
  encerramento.
- Parada há **15 dias** em "aplicada", a candidatura recebe uma sugestão de follow-up. Marcar como
  feito reinicia a contagem.

## Painel

- **Candidaturas:** enviadas, taxa de avanço, mediana de dias até avançar, funil e envios por semana.
- **Vagas:** quantas "júnior" pedem experiência demais, quantas escondem o salário e as tecnologias
  que mais faltam no seu feed.

O funil considera a última etapa antes de encerrar, então um cartão movido por engano e devolvido
não conta. Entrevista e teste técnico formam um degrau só, porque a ordem varia entre empresas.
Todo gráfico tem a versão em tabela.

## Decisões do front-end

- O access token fica só na memória; a sessão se recupera pelo cookie `HttpOnly`. A renovação é
  única mesmo com várias abas, usando a Web Locks API.
- Descrições vêm de terceiros: o Markdown é renderizado sem HTML, sem imagens (para não rastrear
  quem lê) e sem links executáveis.
- Os formulários validam com os mesmos schemas Zod da API.

## Coleta de vagas

| Fonte                                                   | Como é lida                    | Frequência |
| ------------------------------------------------------- | ------------------------------ | ---------- |
| [frontendbr/vagas](https://github.com/frontendbr/vagas) | API oficial do GitHub (issues) | 4 horas    |
| [backend-br/vagas](https://github.com/backend-br/vagas) | API oficial do GitHub (issues) | 4 horas    |
| [Remotive](https://remotive.com)                        | API pública                    | 6 horas    |
| Cadastro manual                                         | Link colado pela pessoa        | na hora    |

```mermaid
flowchart LR
  S[Agendamento por fonte] -->|fila source-collection| C[Adapter coleta]
  C --> P[(Publicação bruta)]
  P -->|fila job-normalization| N[Formato único]
  N -->|fila job-deduplication| D{Já existe?}
  D -->|sim| L[Liga à vaga]
  D -->|não| V[(Nova vaga)]
  L --> E
  V -->|fila job-extraction| E[IA extrai dados]
  E -->|fila job-embedding| M[Embedding da vaga]
  E -->|fila matching| X[(Score por pessoa)]
  M -->|fila matching| X
```

A coleta começa sozinha quando a API sobe. Para desligar, use `INGESTION_SCHEDULE_ENABLED=false`.

### Adapters

Cada fonte implementa a [mesma interface](apps/api/src/sources/source-adapter.ts): `collect` traz
publicações e `normalize` as converte para o formato único (título, empresa, descrição em
Markdown, link, data e etiquetas). Para acrescentar uma fonte, escreva o adapter, registre-o no
[registro](apps/api/src/sources/source-registry.ts) e declare-a em
[built-in-sources](apps/api/src/sources/built-in-sources.ts).

### Deduplicação

Duas publicações são a mesma vaga quando o título normalizado é igual (`Dev Back End Jr.` e
`Desenvolvedor(a) Back-end Júnior` coincidem; júnior e pleno, não), foram publicadas com até 90
dias de distância e:

- a empresa é a mesma e a descrição tem **ao menos 50%** de semelhança; ou
- a empresa não é conhecida em um dos lados e a semelhança é de **ao menos 80%**.

Empresas diferentes nunca são unidas. A semelhança é o índice de Jaccard sobre sequências de três
palavras. As regras são [funções puras](apps/api/src/ingestion/deduplication) com testes.

### Limites e boas práticas com as fontes

- **GitHub:** coleta incremental (só o que mudou), pausa antes de esgotar a cota e, quando a API
  pede, adia o job até a liberação. Um `GITHUB_TOKEN` sem escopos eleva o limite de 60 para 5.000
  requisições por hora.
- **Remotive:** no máximo quatro consultas por dia, contando novas tentativas e disparos manuais,
  com a fonte e o link original exibidos em cada vaga. Leia os
  [termos da API](https://remotive.com/api-documentation) antes de publicar uma instância: eles
  restringem o uso das vagas para captar cadastros. A fonte pode ser desligada pela API.
- **Nada de scraping:** o Radar não lê páginas de sites. No cadastro manual, links já coletados e
  issues do GitHub são reconhecidos; para os demais, a pessoa informa título e descrição.
- Cada coleta tem até cinco tentativas, com intervalo crescente entre elas.
- Do GitHub só se guardam título, corpo, etiquetas, link e datas, sem dados de quem publicou.

### Privacidade das vagas manuais

Vagas cadastradas à mão são visíveis apenas a quem as cadastrou. Se a mesma vaga aparecer depois
em uma fonte pública, o texto público substitui o colado.

## Análise das vagas

De cada vaga a IA extrai o nível que os requisitos realmente pedem, os anos de experiência, a
stack, os requisitos obrigatórios e desejáveis, regime, modelo, salário, se exige inglês e um resumo
de três linhas. O nível anunciado no título é calculado
[no código](apps/api/src/matching/scoring/title-level.ts), sem IA.

- Uma vaga só é analisada de novo se o texto mudar.
- Resposta inválida é pedida mais uma vez; se falhar, a vaga fica como **falha na análise** e o
  mesmo texto não é reenviado.
- Sem chave ou com o limite diário esgotado, a vaga fica pendente. Uma varredura a cada 15 minutos
  retoma o que ficou para trás.

## Como o score é calculado

Cada vaga recebe, para cada pessoa, uma nota de 0 a 100: a média ponderada de quatro componentes.

| Componente | Peso | Como é medido (0 a 100)                                                            |
| ---------- | ---- | ---------------------------------------------------------------------------------- |
| Stack      | 40   | Parcela das tecnologias da vaga que a pessoa tem                                   |
| Nível      | 25   | 100 no nível procurado, 40 a um nível de distância, 0 além disso                   |
| Semelhança | 25   | Cosseno entre os embeddings do perfil e da vaga: 0,30 vale 0 e 0,80 vale 100       |
| Salário    | 10   | 100 se toda a faixa atende o mínimo; de 50 a 100 se só parte dela; 0 se nem o teto |

```text
score = Σ(peso × componente) / Σ(pesos)
```

**Dado ausente vale 50.** Se o anúncio não informa algo, o componente aparece vazio e entra na conta
com uma nota neutra. Assim, uma vaga pouco informativa não ganha nota alta só pelo que sobrou.

**Exemplo:** stack 50, nível 40 (a vaga é pleno e você busca júnior), semelhança 100 e salário 100
dão (40×50 + 25×40 + 25×100 + 10×100) / 100 = **65**.

**Stack:** considera as tecnologias do currículo base e as declaradas nas preferências. Grafias são
unificadas (`Node.js` = `NodeJS`, `Postgres` = `PostgreSQL`) e algumas implicações valem em um só
sentido: quem sabe TypeScript sabe JavaScript, não o contrário. Cada vaga guarda o que você **tem**
e o que **falta**.

**Salário:** convertido para reais por mês (hora × 168, ano ÷ 12) com câmbio fixo. Sem moeda
conhecida ou período, não há comparação.

### Filtros eliminatórios

A vaga sai do feed quando o anúncio informa algo que contraria as preferências:

| Motivo  | Regra                                                                     |
| ------- | ------------------------------------------------------------------------- |
| Inglês  | A vaga exige e você não aceita                                            |
| Nível   | Dois níveis ou mais de distância do que você busca                        |
| Modelo  | Fora dos modelos marcados                                                 |
| Regime  | Fora dos regimes marcados (quem busca estágio aceita contrato de estágio) |
| Salário | O teto da vaga é menor que o seu mínimo                                   |

Dado desconhecido nunca elimina, e preferência em branco não filtra. O detalhe da vaga mostra o
motivo da exclusão.

### Alertas

- **Júnior só no título:** o título diz júnior e a vaga pede 3 anos ou mais.
- **Salário não informado.**
- **Vaga antiga:** publicada há mais de 30 dias.

### Configuração

Pesos, limites e câmbio ficam em [`apps/api/config/scoring.json`](apps/api/config/scoring.json)
(ou no arquivo indicado por `SCORING_CONFIG_PATH`), validado na inicialização. As taxas de câmbio
são aproximadas, de novembro de 2026: atualize-as. A faixa de semelhança depende do modelo de
embedding e é um ponto de partida a calibrar. Ao mudar o arquivo, as notas são recalculadas na
varredura seguinte, que também roda quando a API sobe.

O cálculo, os filtros e os alertas são [funções puras](apps/api/src/matching/scoring) com testes.

## Administração

```bash
pnpm admin:promote voce@exemplo.com   # depois de criar a conta
```

- **Painel de filas (Bull Board):** <http://localhost:3333/admin/queues>, com e-mail e senha de um
  administrador. Fora da sua máquina, use somente com HTTPS.
- **Fontes:** `GET /sources` lista, `PATCH /sources/{id}` liga ou desliga,
  `POST /sources/{id}/runs` coleta agora e `GET /sources/{id}/runs` mostra o histórico.

## Currículo base

```mermaid
flowchart LR
  A[PDF] -->|texto extraído na API| B[(Upload)]
  B -->|fila resume-extraction| C[IA + validação Zod]
  C --> D[Rascunho estruturado]
  D -->|usuário confere e corrige| E[Base confirmada]
  E -->|fila profile-embedding| F[(Embedding do perfil)]
  P[Preferências] --> F
```

- O PDF não é armazenado: apenas o texto extraído.
- Uma versão confirmada é imutável. Para mudar, abre-se uma revisão, que vira uma nova versão.
- O mesmo arquivo não é enviado à IA duas vezes.
- O embedding só é refeito quando o currículo, as preferências ou o modelo mudam.

## Análise e ajuste do currículo

Na tela de qualquer vaga, **Analisar meu currículo** compara a versão base confirmada com o anúncio:

- nota de 0 a 100 do currículo, separada do score do feed;
- requisitos atendidos, cada um com o trecho que comprova (o código confere se o trecho existe);
- o que você tem e o currículo mostra pouco, as lacunas, as palavras-chave ausentes (ATS) e
  sugestões por seção.

A análise fica em cache por par **versão do currículo + texto da vaga**: só se chama a IA de novo se
um dos dois mudar ou se um pedido anterior falhou.

Com a nota abaixo de 75, a tela recomenda **Ajustar currículo para esta vaga**. A comparação mostra
original e ajustado lado a lado, com as mudanças destacadas; cada sugestão é aceita, rejeitada ou
editada. Ao salvar:

1. nasce uma versão **ajustada**, ligada à vaga e ao currículo base, que não muda mais;
2. o cartão da vaga no quadro passa a apontar para ela, a menos que a candidatura já tenha sido
   enviada (aí fica registrada a versão que a empresa recebeu);
3. a análise roda de novo e a tela mostra a nota antes e depois.

Qualquer versão confirmada pode ser exportada em **PDF**: uma coluna, texto selecionável, sem
tabelas nem imagens. A **carta de apresentação** é opcional e segue a mesma regra abaixo.

```mermaid
flowchart LR
  B[Base confirmada] --> A[IA: análise]
  A --> T[IA: sugestões]
  T --> V{Verificação\nde entidades}
  V -->|item novo| X[Bloqueada]
  X -->|texto editado| V
  V -->|ok| D[Você decide]
  D --> F{Documento inteiro\ncontra a base}
  F --> S[Versão ajustada] --> PDF
  S --> Q[Cartão no quadro]
```

## Como o ajuste garante que nada é inventado

A regra: a IA não pode criar experiência, tecnologia, cargo, empresa, data, formação ou
certificação. Só reescrever, reordenar e destacar o que está no currículo base ou no perfil. O que a
vaga pede e você não tem aparece como **lacuna**. Confiar só no prompt não bastaria, então há várias
barreiras:

1. **Formato da resposta.** A IA só tem campos para resumo, habilidades, destaques, descrições e
   ordem dos projetos ([schema](apps/api/src/resumes/tailoring/tailoring.schema.ts)). Empresa, cargo,
   datas, formação, certificações e idiomas não têm por onde mudar.
2. **Prompt.** A [regra](apps/api/src/resumes/ai-context.ts) vai nas instruções de sistema, e o
   currículo e o anúncio são marcados como dados.
3. **Verificação de cada sugestão**, em [funções puras](apps/api/src/resumes/integrity). O texto
   novo não pode citar o que o trecho de origem não sustenta:

   | O que é barrado     | Exemplos                                               |
   | ------------------- | ------------------------------------------------------ |
   | Tecnologia          | itens de um léxico próprio e as pedidas pela vaga      |
   | Número              | métricas, anos de experiência, quantidades por extenso |
   | Cargo e senioridade | "sênior", "liderei", "arquiteto"                       |
   | Credencial          | certificação, formação, idioma e nível                 |
   | Nome ou sigla       | empresa, produto ou termo que não aparece no currículo |

   Cada experiência e projeto só vale o que é dele: "Docker", usado em um projeto, pode entrar na
   lista de habilidades, mas não em um emprego.

4. **Decisão.** Sugestão bloqueada não pode ser aceita: a API recusa e o banco tem uma restrição
   `CHECK`. O texto que você edita passa pela mesma verificação. Se o item for verdade, ele entra
   primeiro no currículo base, que é a fonte da verdade.
5. **Documento inteiro.** Antes de salvar, a versão montada é comparada com a base: empresas,
   cargos, datas, formação, certificações, idiomas e tecnologias.
6. **Carta.** Frases com qualquer item novo são removidas, e a tela diz quais itens saíram.

Os testes usam uma vaga que pede o que o currículo de teste não tem, simulam uma IA desobediente e
conferem que nada disso chega à versão ajustada
([unitários](apps/api/src/resumes/integrity/never-invent.spec.ts) e
[ponta a ponta](apps/api/test/resume-ai.e2e-spec.ts)).

**Limites.** A verificação compara palavras, não sentidos. Ela não percebe um exagero escrito só com
palavras comuns ("melhorou muito o desempenho"), uma tecnologia fora do léxico escrita em
minúsculas e que a vaga não cite, nem um nome desconhecido na primeira palavra de uma frase. Também
pode barrar uma reescrita legítima. Por isso nada entra no currículo sem a sua aprovação.

## Uso de IA com custo controlado

Toda chamada passa por um [único serviço](apps/api/src/ai/ai.service.ts), qualquer que seja o
provedor:

1. confere o limite diário de tokens (`AI_DAILY_TOKEN_LIMIT`);
2. registra os tokens de cada chamada;
3. valida a resposta com Zod;
4. se for inválida, tenta mais uma vez e então marca a tarefa como falha.

## Segurança e privacidade

- Senhas com Argon2id.
- Access token curto (15 min) e refresh token de uso único, guardado apenas como hash. O reuso de um
  token já trocado encerra a sessão inteira.
- No navegador, o refresh token fica em um cookie `HttpOnly` que o JavaScript não lê.
- Limite de tentativas no cadastro, no login, no upload e nos pedidos de análise, ajuste e carta.
- Na análise e no ajuste, nome, e-mail, telefone e links não são enviados à IA. A carta envia o nome,
  para a despedida.
- **Dados de currículo não vão para os logs.** Das requisições registram-se método, caminho e
  status; dos erros, tipo, código e pilha, nunca a mensagem, que pode repetir os dados. Um
  [teste](apps/api/test/resumes.e2e-spec.ts) provoca falhas e verifica que nada vazou.
- O texto enviado para o embedding não leva nome, contatos, empresas nem instituições.

## Qualidade

```bash
pnpm lint
pnpm typecheck
pnpm test          # unitários da API, do pacote compartilhado e da interface web
pnpm test:e2e      # API completa com banco e filas reais; a IA é simulada
pnpm db:check      # schema e migrações em sincronia
```

## Deploy na Render

O arquivo [`render.yaml`](render.yaml) descreve três peças na Render: a API (que também processa as
filas), o app web estático e um Postgres com pgvector. O Redis é externo, por exemplo o plano
gratuito do Redis Cloud, porque a Render permite um único Key Value gratuito por workspace.

```mermaid
flowchart LR
  N[Navegador] --> W[App web estático]
  W -->|/api/*| A[API + filas]
  A --> P[(Postgres + pgvector)]
  A --> R[(Redis externo)]
```

O navegador só fala com o endereço do app web, que repassa `/api/*` à API. Dois subdomínios de
`onrender.com` contam como sites diferentes, e o cookie de sessão não atravessaria de um para o
outro.

### Passo a passo

1. Crie um banco Redis, de preferência em uma região próxima de `virginia`, com a política de
   memória `noeviction`, exigida pelo BullMQ. Se houver TLS, use o endereço `rediss://`: sem ele, a
   senha atravessa a internet sem cifra.
2. Envie o repositório ao GitHub. No painel da Render, escolha **New → Blueprint** e selecione-o.
3. Informe o `REDIS_URL` (`redis://default:<senha>@<host>:<porta>`) e a `GEMINI_API_KEY`. O
   `GITHUB_TOKEN` é opcional. A Render só pergunta esses valores na criação do Blueprint: se o
   serviço da API nascer em uma sincronização posterior, cadastre-os na aba _Environment_ dele.

   No plano gratuito do Gemini, o Google pode usar e revisar o conteúdo enviado: não use currículos
   reais. Para publicar sem IA, mude `AI_PROVIDER` para `none` no `render.yaml`.

4. Confira os endereços criados. Se forem diferentes de `radar-vagas-web.onrender.com` e
   `radar-vagas-api.onrender.com`, corrija no `render.yaml` o `WEB_ORIGIN` e o destino do rewrite.
5. Abra `https://<app-web>/api/health`: a resposta esperada é `{"status":"ok"}`.
6. Ajuste o `TRUST_PROXY_HOPS`, como abaixo.
7. Para ter a demonstração, mude `ALLOW_DEMO_SEED` e `VITE_DEMO_LOGIN` para `true` no
   `render.yaml`. A conta criada tem senha pública, então qualquer visitante pode alterar os dados
   dela. Ao voltar o `ALLOW_DEMO_SEED` para `false`, a API apaga essa conta e as vagas fictícias
   quando inicia.

As migrações rodam sempre que a API inicia.

### Ajustando o `TRUST_PROXY_HOPS`

O limite de tentativas é por IP, e o IP depende de quantos proxies há na frente da API. Abra
`https://<app-web>/api/health/client-ip` e compare com o seu IP público:

- se aparecer outro endereço, aumente o valor em 1 e repita;
- quando aparecer o seu, pare: um número maior que o real permite forjar o endereço.

Confira também que o valor não pode ser forjado. A resposta deve continuar a mesma com um cabeçalho
inventado:

```bash
curl -H "X-Forwarded-For: 198.51.100.9" https://<app-web>/api/health/client-ip
```

A API continua acessível direto pelo endereço dela, por um caminho com menos proxies. Repita o
`curl` em `https://<api>/health/client-ip`: se ali o endereço inventado aparecer, quem chamar a API
diretamente consegue escapar do limite por IP.

### Administrador

O plano gratuito não tem terminal. Libere o seu IP no banco (painel do Postgres, _Access Control_),
copie a _External Database URL_ e rode na sua máquina, depois de criar a conta pelo site:

```powershell
$env:DATABASE_URL = '<external database url>?sslmode=require'
pnpm admin:promote voce@exemplo.com
```

O painel de filas fica em `https://<api>/admin/queues`, e o Swagger em `https://<api>/docs`.

### Limites do plano gratuito

- A API dorme depois de 15 minutos sem acesso e leva cerca de um minuto para acordar. Enquanto
  dorme, não coleta nem processa vagas.
- O Postgres expira 30 dias depois de criado.
- O Redis gratuito não tem réplica nem cópia de segurança, e pode apagar bancos parados. Se os
  dados se perderem, a coleta é reagendada e a varredura recupera a análise, o embedding e a nota
  das vagas pendentes. Pedidos sobre o currículo que estavam na fila não são retomados por ela.
- O Redis Cloud gratuito aceita 30 conexões. Por isso as filas dividem uma conexão só.

## Banco de dados

O schema está em [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma). Regras que o
Prisma não expressa (extensão pgvector, índices HNSW e constraints `CHECK`) foram escritas à mão no
fim da migração inicial e são cobertas por [testes](apps/api/test/database.e2e-spec.ts).

Ao criar uma migração que toque nas colunas `embedding`, gere com `--create-only` e confira que o
índice continua sendo `USING hnsw (embedding vector_cosine_ops)`.
