# Programa SOL, GRD & SGI no Microsoft Fabric (Fabric Apps / Rayfin)

Esta branch (`fabric`) modela o app como um **Fabric App** (Rayfin, SDK/CLI 2.1.0 — *preview*). O ambiente local
(`npm run dev`, servidor Node + SQLite) continua funcionando igual. As **regras de negócio são as mesmas** nos dois
ambientes: `server/functions/*.js` roda no servidor local e também dentro das funções do Fabric.

## Como fica cada parte

| Parte | Local (`npm run dev`) | Fabric App |
| --- | --- | --- |
| Site (React) | Vite + `server/index.js` | **Static hosting** do Fabric (`dist/`, gerado por `npm run build:fabric`) |
| Login | seletor "Usuário de teste" | **Entra ID pelo Fabric**: automático dentro do portal; fora dele, botão "Entrar com o Fabric" |
| Banco de dados | SQLite (`server/data/app.db`) | **SQL do app** (MSSQL), tabelas geradas de `rayfin/data/*.ts` |
| Regras (funções) | `POST /api/functions/<nome>` | **Funções do app** (`rayfin/functions`): uma por função do `src/lib/fns.js` (`inspecao.dadosSelecao` → `inspecaoDadosSelecao`; o grupo `admin` vira `gestao`: `admin.indicadores` → `gestaoIndicadores`, porque no Fabric funções com nome começando por `admin` falham com `WorkloadException/NotFound`) |
| Fotos, assinaturas e anexos | pasta `server/data/uploads` (`/uploads/...`) | **Storage do app**, pasta `arquivos` (até 25 MB); no banco fica `fabric://arquivos/<mês>/<uuid>__nome.ext` |
| E-mail do plano de ação | Fluxo do Power Automate, se configurado; senão SMTP (ou arquivo em `outbox`) | **Fluxo do Power Automate** configurado em Admin › Configurar e-mails › Envio (ver "E-mail" abaixo) |

### Banco de dados
- Uma tabela por entidade: o Rayfin usa o plural do nome da classe (`Inspecaos`, `PlanoDeAcaos`, `Usuarios`...).
- Toda tabela tem `id` (uuid), `created_date`, `updated_date` (texto ISO) e `created_by` (e-mail).
- O `Checklist` e as `Metricas` da inspeção, que no Base44/local ficam dentro do registro, viram as tabelas filhas
  `ItemInspecaos` e `MetricaInspecaos`. As fotos de cada item ficam numa coluna de texto em JSON.
- Textos com mais de 4000 caracteres (corpo dos modelos de e-mail, ação do plano) continuam na tabela `TextoLongos`.
- **O navegador não grava direto no banco**: toda gravação passa pelas funções, que checam o perfil
  (admin/inspetor/auditor/preenchedor) como no servidor local. As regras de leitura em `rayfin/data` limitam a leitura
  direta (ex.: cada inspetor só lê as próprias inspeções).
- As funções acessam o banco com `ctx.sql` (identidade do app). A camada `rayfin/functions/src/sqlEntidades.ts`
  oferece às regras a mesma interface do banco local (`list/filter/get/create/update/delete`), mais leituras econômicas
  (`filtrarCampos`, `contar`, `agrupar`, `atualizarColunas`) que as regras usam por `server/lib/leitura.js`
  (no banco local e no Base44 o mesmo resultado sai em memória).
- A inspeção guarda o **resumo do Plano de Ação** (`QtdNaoConformes`, `PANaoIniciados`, `PAEmAndamento`,
  `PAFinalizados`, `PAPendente`), atualizado ao salvar a inspeção e ao salvar um plano. As listagens e os indicadores
  leem só esse resumo, sem o checklist e sem os planos. Ver "Consumo de capacidade (CU)".

### Perfis e administradores
- O perfil (admin/usuário) vem da tabela `Usuarios`, gerenciada em **Admin › Usuários**, como no local.
- Para o primeiro acesso há o segredo **`ADMINS_INICIAIS`**: e-mails separados por `;`. Quem estiver na lista entra
  sempre como administrador.
- Quem tem acesso ao app no Fabric mas não está em `Usuarios` entra como usuário comum. O que cada um vê depende
  dos cadastros (Inspetor, Auditor) e dos vínculos, como hoje.

### E-mail (Power Automate)
O Fabric não tem como enviar e-mail sozinho: o Microsoft Graph exige permissão no Entra ID, e o Fabric só emite token
de outro recurso quando o item usa uma identidade própria (testado: `GenericConnectionCustomAudienceRequiresItemIdentity`).
Os e-mails saem por um **fluxo do Power Automate**:

1. No Power Automate, crie um fluxo de nuvem instantâneo com o gatilho **"Quando uma solicitação HTTP é recebida"**
   (conector premium: exige licença Power Automate Premium de quem é dono do fluxo).
2. Em "Quem pode disparar o fluxo", escolha **Qualquer pessoa**: a função chama a URL sem login, e a assinatura
   (`sig=...`) na URL é a proteção. Trate a URL como senha.
3. Esquema JSON do corpo (também na tela, com botão Copiar):
   `{ "type": "object", "properties": { "destinatarios": { "type": "string" }, "assunto": { "type": "string" }, "corpo": { "type": "string" } }, "required": ["destinatarios", "assunto", "corpo"] }`
4. Ação **"Enviar um email (V2)"** (Office 365 Outlook): Para = `destinatarios`, Assunto = `assunto`, Corpo = `corpo`
   (ou "Enviar um email de uma caixa de correio compartilhada (V2)").
5. Ação **"Resposta"** com código 200 depois do envio. Sem ela o gatilho responde 202 assim que recebe, e o app
   marca "e-mail enviado" mesmo que o envio falhe depois.
6. Copie a **URL HTTP** do gatilho e cole em **Admin › Configurar e-mails › Envio**; use "Enviar e-mail de teste".

O app chama o fluxo **uma vez por destinatário** (`destinatarios` traz um endereço), com o HTML pronto (modelo,
variáveis e modo teste aplicados). Qualquer resposta fora de 2xx vira falha daquele destinatário, registrada no Log.
A URL fica em `ConfiguracaoEmail.EndpointEnvio` e só as funções a leem: as telas recebem só o resumo (servidor, sem a
assinatura), e ela não vai para o Log. Código em `server/lib/envioFluxo.js` (vale também no servidor local e no
Base44). Sem a URL, cada envio volta como "nao-configurado" e a inspeção não é marcada como "e-mail enviado".

## Consumo de capacidade (CU)
O banco do app consome CU pelo que lê. As telas foram ajustadas para ler só o necessário, sem mudar o que mostram:

| Onde | Como lê |
| --- | --- |
| Admin › Inspeções | **Mês e ano obrigatórios** (começa no mês atual, sem a opção "Todos"): o banco lê só as inspeções do mês, só as colunas da lista, com o resumo do PA gravado na inspeção. A planilha SOL/GRD exporta o mês/ano filtrado |
| Admin › Início (indicadores) | `COUNT`/`SUM ... GROUP BY` no próprio banco, sobre o resumo do PA; cadastros só contados |
| Plano de Ação › lista | Só as inspeções dos locais do usuário (e do período, se escolhido), sem checklist e sem planos |
| Plano de Ação › abrir, Disparos, Planilha | Só os planos da inspeção; só as inspeções do mês/janela do disparo |
| Perfil (toda chamada) | Guardado por 60 s na instância da função (`contexto.ts`); descartado na hora quando essa instância grava em Usuarios, Inspetor, Auditor ou Vinculo. **Outra instância pode levar até 60 s para ver uma mudança de perfil** |
| Navegador | Cadastros (tela de seleção, cadastros do Admin) ficam 10 min em cache, e quem grava um cadastro atualiza na hora. Fotos e anexos são baixados do Storage **uma vez só**: ficam no Cache API do navegador (`src/api/cacheArquivos.js`, até 200 MB), inclusive o arquivo que o próprio usuário acabou de enviar. Sair do app apaga esse cache |

**Inspeções gravadas antes do resumo** (deploy anterior a estes campos): o resumo é calculado e gravado na primeira vez
que cada uma aparece numa lista. A primeira abertura de Admin › Início depois do deploy grava o resumo de todas (custa
uma vez o que a tela custava antes; o que passar de 60 s é contado em memória e gravado na abertura seguinte).

Para comparar versões do código sem deploy: `npm run medir:fabric` (volume sintético de 3 anos, mostra consultas,
linhas e KB lidos por tela; `-- --anos 1`, `-- --sem-resumo` para simular dados antigos). Os números servem para
comparar, não são o CU exato. O consumo real aparece no app **Fabric Capacity Metrics**.

## Pré-requisitos
- Node.js 20+ (testado com 24), `npm install` na raiz e em `rayfin/functions`.
- Workspace do Fabric com capacidade e permissão para criar Fabric Apps (*preview*).
- No Windows o caminho desta pasta tem `&`, o que quebra o `npx`. Por isso use **`npm run rayfin -- <comando>`**
  (chama `node node_modules/@microsoft/rayfin-cli/scripts/main`).

## Deploy
```bash
npm install
npm --prefix rayfin/functions install

npm run rayfin -- login                       # conta Microsoft com acesso ao workspace
npm run rayfin -- up                          # cria/atualiza o item: banco, storage, funções e site
npm run rayfin -- secret set ADMINS_INICIAIS  # ex.: "fulano@icl-group.com;ciclano@icl-group.com"
```
O `up` roda os builds configurados em `rayfin/rayfin.yml`: `npm run build` em `rayfin/functions` (gera
`src/function_app.ts` e confere os tipos) e `npm run build:fabric` na raiz (site com o cliente do Fabric).

### Primeira carga de dados
O banco do app começa vazio. Para levar os cadastros (unidades, áreas, processos, checklists, pilares, pessoas,
vínculos, tipos de inspeção, usuários) e, se quiser, o histórico:
```bash
node node_modules/typescript/bin/tsc -b rayfin
node rayfin/ferramentas/gerar-carga-sql.mjs server/data/app.db rayfin/.temp/carga-inicial.sql   # --sem-historico = só cadastros
```
Depois rode o `.sql` gerado no banco do app (SSMS, Azure Data Studio ou VS Code com a extensão SQL Server, usando a
cadeia de conexão do banco SQL do item no Fabric — o editor de consultas do portal é só leitura), **com o banco vazio**.
O script mantém ids e datas e usa a mesma separação em tabelas da camada das funções.
Fotos antigas (`/uploads/...`) não são copiadas para o Storage: as referências continuam apontando para o servidor antigo.

**Carga de PRD a partir da planilha do sistema antigo** (uma aba por tabela, ex.: `cadastros_dimensoes.xlsx`):
```bash
npm run carga:planilha -- cadastros_dimensoes.xlsx
```
Converte as tabelas antigas para as entidades do app (tabelas de ligação → `Vinculo`, `TipoDeFormulario` →
`TipoDeInspecao.Programa`, ids numéricos de itens → uuids fixos, remonta a aba `ItemSgi` quebrada), mostra um resumo
com os avisos e **envia direto para o app publicado** pela função `cargaDados` (só administradores), em lotes — sem
conectar no banco. Usa o login do Rayfin CLI e os dados do deploy em `rayfin/.env` (rode na pasta onde fez o
`rayfin up`; ou passe `--api <url> --chave <chave>`, valores de `npm run rayfin -- up status`). Ids que já existem são
pulados: se cair no meio, rode de novo. `--sql` só gera `rayfin/.temp/carga-planilha.sql`, sem enviar.
Faça antes o `rayfin up` da versão atual (função `cargaDados` e `ItemSgi.Procedimento` com 2000 caracteres).

## Diagnóstico no Fabric
Em **Admin › Diagnóstico** (só aparece no Fabric), o botão "Rodar diagnóstico" mostra:
- a versão (commit) do site e das funções publicadas — para conferir se o último `up` pegou;
- a função `diagnostico`, que roda **dentro** do Fabric as regras do Painel, Inspeções e Usuários e devolve o erro
  real de cada uma (mensagem, status, pilha, detalhes do SQL);
- as mesmas funções chamadas direto do navegador, com todos os detalhes do erro devolvido pelo Fabric.

Se as regras funcionam dentro do `diagnostico` mas falham na chamada direta, o problema é a chamada da função pelo
Fabric (nome, publicação), não a regra. Use "Copiar resultado" para enviar o relatório.

## Desenvolvimento e testes
- `npm run test:fabric` roda a bateria `tests/e2e-api.mjs` **contra as funções do Fabric**, sem deploy. As funções
  são empacotadas com esbuild como no deploy e rodam sobre um SQL emulado (SQLite com as tabelas geradas de
  `rayfin/data`). Não substitui um teste no Fabric de verdade (T-SQL real, limites do serviço, login), mas pega
  diferenças de regra e de mapeamento das tabelas.
- `npm run test:e2e` continua testando o ambiente local (API e interface).
- `npm run medir:fabric` mede o que cada tela lê do banco (ver "Consumo de capacidade").
- `npm run dev:fabric` abre o site em modo Fabric apontando para um app já publicado. Precisa de `VITE_RAYFIN_API_URL`,
  `VITE_RAYFIN_PUBLISHABLE_KEY` e `VITE_FABRIC_*` num `.env.local`, e de `http://localhost:5173` em `allowedRedirectUris`.
- Ao criar uma função nova em `server/functions` e `src/lib/fns.js`, rode `npm --prefix rayfin/functions run build`
  para registrar a função no Fabric (o `function_app.ts` é gerado).

## Arquivos
| Arquivo | O que é |
| --- | --- |
| `rayfin/rayfin.yml` | Configuração do item (auth Fabric, banco MSSQL, storage, funções, site) |
| `rayfin/data/*.ts` | Entidades (tabelas, tipos, tamanhos e regras de leitura) |
| `rayfin/storage/Arquivos.ts` | Pasta `arquivos` do Storage (25 MB, leitura/gravação para usuários logados) |
| `rayfin/functions/scripts/gerar.mjs` | Gera `src/function_app.ts` (registro das funções) e `src/modelos.gerado.ts` (modelo de e-mail padrão) |
| `rayfin/functions/src/executar.ts` | Executa a regra de `server/functions` e devolve `{ ok, data }` / `{ ok: false, status, message }` |
| `rayfin/functions/src/contexto.ts` | Usuário logado, perfil, admins iniciais, envio de e-mail padrão (sem o fluxo) |
| `rayfin/functions/src/sqlEntidades.ts` | Camada de dados sobre `ctx.sql` (mesma interface do banco local) |
| `rayfin/ferramentas/` | SQL emulado (testes) e gerador da carga inicial |
| `src/api/fabricClient.js` | Cliente do navegador no Fabric, com a mesma interface de `base44Client.js` (o Vite troca um pelo outro no modo `fabric`) |
| `src/components/Arquivo.jsx` | Exibe/baixa arquivos `fabric://` do Storage (no local, usa a URL direto) |
| `tests/fabric/` | Servidor e roteiro do `npm run test:fabric` |

## Limitações conhecidas (preview)
- `ctx.sql` só funciona com o app publicado (não há execução local das funções com banco real).
- Resultados de consulta são limitados por chamada: a camada de dados pagina de 500 em 500 linhas.
- Tempo máximo de uma função: 240 s; parâmetros até 4 MB (fotos vão direto ao Storage, não passam pelas funções).
- O SDK está em *preview*: confira mudanças de API ao atualizar `@microsoft/rayfin-*`.
