# AGENTS.md — Guia do projeto

Este projeto é a **migração dos 3 apps Power Apps** do Programa SOL, GRD & SGI (ICL) — **Admin**, **Inspeção** e **Plano de Ação** — para **um Microsoft Fabric App** (Rayfin 2.1). Deploy, configuração e limites do Fabric: [`FABRIC.md`](FABRIC.md).

## Como o projeto roda

- **No Fabric (produção):** site estático (`npm run build:fabric` → `dist/`), funções (`rayfin/functions`), banco SQL (tabelas de `rayfin/data`) e Storage (`rayfin/storage`). O navegador só chama as funções; as funções leem e gravam no banco com a identidade do app (`ctx.sql`).
- **Local (`npm run dev`):** um servidor Node (`server/`) com banco SQLite, para desenvolver e testar sem deploy. Usa **as mesmas regras** (`server/functions/*.js`) e **o mesmo esquema** (`rayfin/data/*.ts`, lido por `server/lib/esquemas.js`). Não há login: entra como administrador e o seletor "Usuário de teste" troca o perfil.
- As regras de `server/functions/*.js` dependem só do `ctx` (`ctx.sr`, `ctx.user`, `ctx.email`, `ctx.pendentes`), que o servidor local (`server/index.js`) e as funções do Fabric (`rayfin/functions/src/contexto.ts`) montam cada um do seu jeito. Ao mudar uma regra, rode `npm run test:e2e` **e** `npm run test:fabric`.

## Mapa da estrutura

| Pasta / arquivo | O que é |
| --- | --- |
| `rayfin/data/*.ts` | Tabelas do banco (campos, tipos, tamanhos, obrigatórios, valores permitidos e regra de leitura). **Fonte única do esquema**: o Fabric cria as colunas no `npx rayfin up` e o servidor local lê os mesmos arquivos |
| `rayfin/functions/` | Funções do Fabric: `src/executar.ts` roda a regra de `server/functions`, `src/sqlEntidades.ts` é a camada de dados sobre `ctx.sql`, `scripts/gerar.mjs` gera o registro das funções (`function_app.ts`) |
| `rayfin/rayfin.yml` | Configuração do item (auth, banco, storage, funções, site) |
| `server/functions/inspecao.js`, `plano.js`, `admin.js` | Regras de negócio dos apps Inspeção, Plano de Ação e Admin (compartilhadas entre Fabric e local) |
| `server/lib/access.js` | Perfis Admin / Inspetor / Auditor / Preenchedor |
| `server/lib/views.js` | Equivalentes das VIEWS SQL (UnidadeAreaProcesso_vw etc.) |
| `server/lib/inspecoes.js` | Resumo de inspeções / contagem de planos / prazo e atraso |
| `server/lib/leitura.js` | Leituras econômicas (`lerCampos`, `contar`, `agrupar`, `atualizarColunas`): SQL no Fabric, em memória no local |
| `server/lib/log.js` | `RegistrarAtividade_sp` → entidade `LogAuditoria` |
| `server/lib/envioFluxo.js` | Envio de e-mail pelo fluxo do Power Automate |
| `server/index.js`, `server/lib/entities.js`, `db.js`, `esquemas.js`, `auth.js`, `email.js`, `server/seed.js` | Só do ambiente local (HTTP, banco SQLite, usuário simulado, SMTP, dados iniciais) |
| `src/api/base44Client.js` | Cliente do navegador no ambiente local (o nome é histórico). No build do Fabric o Vite o troca por `src/api/fabricClient.js`, com a mesma interface |
| `src/lib/fns.js` | Camada de dados das páginas: cada função chama `call("grupo.nome")`, que vira a função `grupoNome` no Fabric (o grupo `admin` é publicado como `gestao`, ver `src/lib/nomeFuncao.js`) |
| `src/emails/PlanoDeAcao.html` | Modelo **padrão** do e-mail "Resultado e Plano de Ação" (`{{variavel}}`). O admin pode substituí-lo em Configurar e-mails (entidade `ConfiguracaoEmail`); o corpo é HTML montado por `montarEmail` (`src/lib/emailModelo.js`) |
| `src/routes/` | Rotas por arquivo (TanStack Router): `__root.jsx`, `_authed.jsx`, `_authed/...` (sem página de login) |
| `src/components/AppShell.jsx`, `src/components/menu.js` | Layout **sem cabeçalho**. A navegação parte da tela **Início** (`src/routes/_authed/index.jsx`), com cartões por perfil; Inspeção e Plano de Ação usam a trilha `Trilha` (Início › …, em `comum.jsx`); só a Administração tem menu lateral fixo (`MENU_ADMIN`, em `routes/_authed/admin.jsx`, com "← Início" via `VoltarInicio`) |
| `src/index.css`, `tailwind.config.js`, `src/components/comum.jsx` | Sistema visual: tokens de cor (marinho escuro + ciano como cor de ação; verde/âmbar/vermelho só para status), fonte Inter, botões e abas em pílula, classes `.superficie`, `.select-nativo`, `.th`, `.rolagem-escura`; componentes `PageHeader`, `Secao`, `Trilha`, `Etiqueta`, `MarcaPrograma`, `Avatar`, `ContadoresPA`, `SeloPrazo`; `plano/BotaoPA.jsx` (botão do plano colorido pela situação, com `data-situacao`) |
| `src/components/ui/` | Kit shadcn/ui |
| `src/lib/scores.js` | Cálculo de scores SOL, métricas GRD, filtro SGI — JS puro usado no navegador e no servidor |
| `src/lib/excel.js`, `components/admin/excelCadastros.js`, `excelVinculos.js`, `excelUsuarios.js`, `ImportarExcelDialog.jsx` | Exportar/Importar Excel (.xlsx) dos cadastros, vínculos e usuários — lido e gerado no NAVEGADOR (`read-excel-file`, `write-excel-file`); a gravação usa `admin.importarCadastro` / `admin.importarVinculos` / `admin.importarUsuarios` |
| `src/lib/constantes.js` | Parâmetros de negócio (agendamento obrigatório, unidades sem SGI, e-mail de contato) |

### Como as funções do servidor estão escritas

Toda função recebe `(ctx, data)`:

```js
export async function finalizar(ctx, data) {
  const d = payload.parse(data);           // validação zod
  const a = await getAccess(ctx);          // perfil do usuário
  exigir(podeUsar(a, d.programa));         // autorização
  const { sr } = ctx;                      // sr = entidades com acesso de serviço
  await sr.Inspecao.update(id, {...});
}
```

`ctx` tem `user` (`{ id, email, full_name, role }`), `sr` (entidades com acesso de serviço), `email` (`enviar`, `modeloPadrao`) e `pendentes` (gravações de log que quem hospeda a função espera antes de responder).

**Regra de segurança:** toda função que usa `sr` primeiro chama `getAccess` e `exigir(...)`. Não remova essas checagens. O navegador nunca grava direto nas entidades: só pelas funções.

### Entidades

- Campo novo: acrescente em `rayfin/data/<Entidade>.ts` (o local passa a validar na hora; no Fabric a coluna é criada no `npx rayfin up`). `Inspecao.Checklist[]`/`Metricas[]` ficam nas tabelas filhas `ItemInspecao`/`MetricaInspecao` e textos longos em `TextoLongo` (mapeamento em `rayfin/functions/src/sqlEntidades.ts`); no local ficam dentro do próprio registro.
- `filter(query, "-campo", limite)` aceita os operadores `$in`, `$ne`, `$gte`, `$lte`, `$or`, `$exists` (`server/lib/consulta.js`, mesma semântica no local e no Fabric).
- As listagens usam `server/lib/leitura.js`. O resumo do Plano de Ação fica gravado na Inspecao (`QtdNaoConformes`, `PANaoIniciados`, `PAEmAndamento`, `PAFinalizados`, `PAPendente`; ver `server/lib/inspecoes.js`). Admin › Inspeções exige mês e ano (`admin.listarInspecoes`).

## Regras de negócio (resumo — detalhes nos comentários do código)

- **SOL** (inspeção): respostas Sim / Não / N/A. Item "Não" exige foto de evidência. Sem salvamento parcial. Scores calculados em `calcularSol` — **fiel ao app original**: Score Empresa conta categorias `E` e `S`; Score Total = Empresa + Colaborador. Status: RUIM < 60 ≤ REGULAR < 70 ≤ BOM < 80 ≤ ÓTIMO < 90 ≤ EXCELENTE. Assinatura obrigatória.
- **GRD** (avaliação): Sim / Não, evidência (texto) obrigatória em todos os itens, fotos opcionais. Pode salvar parcial e continuar ("Existe uma avaliação em aberto nessa área, pretende continuar?"); *Acréscimo*: "Nova Avaliação" pede confirmação antes de descartar (GRD e SGI). Só inicia dentro de um **Agendamento** vigente (`EXIGIR_AGENDAMENTO` em `src/lib/constantes.js`). Os períodos e a periodicidade de cada programa são definidos pelo Admin na tela Agendamento — não há periodicidade fixa no código. Métricas por pilar e total (`calcularGrd`). Assinatura obrigatória.
- **SGI** (auditoria): 6 respostas (NC Maior/Menor, Ponto de Melhoria, Ponto Positivo, Conforme, N/A). Questões filtradas por área e Norma/Disciplina (`filtrarItensSgi`). Auditor e Equipe Entrevistada obrigatórios. **Só existe o botão Salvar** (como no original; não há Finalizar). Há **um registro por Unidade/Área + Norma/Disciplina + ano** (campo `Ano` da Inspecao): abrir as mesmas opções no mesmo ano pergunta, como no GRD, se quer **Continuar Avaliação** ou **Nova Avaliação** (descarta a salva do ano e recomeça com os itens atuais); num ano novo começa uma auditoria nova e as dos anos anteriores ficam guardadas no seu ano, só para consulta (não editáveis). O registro salvo já conta como válido (`EmAberto: false`) nas listas/resultado do Admin. Só recebem auditoria SGI **nova** as áreas com algum Responsável SGI vinculado (`Vinculo` com `Programa: "SGI"`): a seleção marca `temRespSgi` em cada local e a tela mostra só essas áreas (e só as unidades que têm alguma); o servidor recusa as outras em `verificarEmAndamento`, `abrirFormulario` e no salvar. A auditoria já salva no ano continua editável se o vínculo for removido depois. Regras em `server/functions/inspecao.js` (`sgiDoAno`, `anoSgi`, `temRespSgi`).
- **Plano de Ação** (SOL e GRD): só quem está vinculado ao local (entidade `Vinculo`) acessa; inspeção inativada mostra o motivo. Um plano por item não conforme; status Em andamento → Finalizado (finalizado fica bloqueado). Enquanto "Em andamento" todos os campos (Resp. pela execução, Área, Nº da nota, data, descritivo e fotos — que podem ser removidas) seguem editáveis; "Resp. pelo preenchimento" (quem criou o plano) aparece no SOL e no GRD e não muda.
- **Admin**: indicadores, inspeções (ativas/inativadas/em aberto), editar, inativar com motivo, enviar e-mail de PA (por inspeção, por mês/unidade no SOL, por tipo/ano no GRD — avisa áreas sem responsáveis; cada e-mail tem uma situação `enviado` / `falha` / `sem-vinculo` / `nao-configurado` (sem fluxo do Power Automate e, no local, sem SMTP: só gravado em `server/data/outbox`); **só `enviado` marca a inspeção como "e-mail enviado"**; é enviado **um e-mail por destinatário**: basta um receber para ficar `enviado`, e quem não recebeu aparece em `falhasDestinatarios` ("Enviado em parte" na tela Disparos e aviso na tela Inspeções); cada destinatário com falha é registrado no Log e o lote continua, e a tela Disparos mostra o resumo com as falhas — ver `enviarEmailPA` em `server/functions/admin.js`; reenviar é permitido), cadastros, vínculos, agendamento, logs, planilhas SOL/GRD (CSV com as colunas dos Office Scripts; no GRD as colunas de pilar são **dinâmicas** — uma por pilar, identificado pelo `PilarId` gravado nos itens da inspeção, ordenadas pela `Ordem` do cadastro; pilar renomeado mantém a coluna com o nome atual, pilar novo ganha coluna, pilar excluído fica como "<nome> (excluído)" — ver `pilaresDaPlanilha` em `src/lib/scores.js`).

## Mapeamento Power Apps → este projeto

| Power Apps / Power Automate | Aqui |
| --- | --- |
| Inspeção › ScreenSelecao | `src/routes/_authed/inspecao/index.jsx` |
| Inspeção › ScreenInspecaoSOL / ScreenAvaliacaoGRD / ScreenAuditoriaSGI | `src/routes/_authed/inspecao/formulario.jsx` + `components/inspecao/*` |
| Plano de Ação › ScreenSelecao / ScreenSelecao_1 / ScreenPlanoDeAcao | `src/routes/_authed/plano-acao/index.jsx`, `lista.jsx`, `$inspecaoId.jsx` |
| Admin › ScreenHome | `src/routes/_authed/admin/index.jsx` |
| Admin › ScreenInspecoes / Inativadas / EmAberto | `src/routes/_authed/admin/inspecoes.jsx` — uma tela só, com o filtro "Situação" (Ativas / Em aberto / Inativas / Todas) (+ `inspecao.$id.jsx`) |
| Admin › ScreenItens, Unidades, Areas, Inspetores, Auditores, Responsaveis, Facilitadores, Gestores, Lideres, NormaResponsaveisSgi, TipoAvaliacao, QuestoesAuditoria | `src/routes/_authed/admin/cadastros.$entidade.jsx` (config em `components/admin/cadastros.js`) |
| Admin › ScreenPilares | `src/routes/_authed/admin/pilares.jsx` |
| Admin › ScreenVinculos | `src/routes/_authed/admin/vinculos.jsx` |
| Admin › ScreenAgendamento | `src/routes/_authed/admin/agendamento.jsx` |
| Admin › ScreenDisparosSol / ScreenDisparosGrd | `src/routes/_authed/admin/disparos.jsx` |
| *(novo)* Admin › Programação › Configurar e-mails | `src/routes/_authed/admin/configurar-emails.jsx` (abas Modo teste / E-mail individual / E-mail em lote / Envio) — entidade `ConfiguracaoEmail` (registro único). **Envio** (`EndpointEnvio`): URL do gatilho HTTP de um fluxo do Power Automate; com ela, todo e-mail sai pelo fluxo (`server/lib/envioFluxo.js`: POST `{ destinatarios, assunto, corpo }`, um destinatário por chamada), em qualquer ambiente; sem ela, pelo envio padrão (`ctx.email.enviar`). A URL é segredo: as telas só recebem `envio.resumo`, e ela não vai para o Log (`salvarEndpointEmail`, `testarEndpointEmail`). **Modo teste** (`ModoTeste`, `DestinatariosTeste`): todos os e-mails de PA vão só para os destinatários de teste com `[TESTE]` no assunto e não marcam a inspeção como enviada. **Modelos** (`Assunto/Corpo` + `Individual` ou `Lote`): assunto e corpo em HTML do e-mail individual (tela Inspeções) e do e-mail em lote (Disparos), com variáveis `{{...}}` (`VARIAVEIS_EMAIL`; **não há `{{link}}`**: o link do app é fixo no corpo, `https://SEU-APP/plano-acao/{{id_inspecao}}` — o editor avisa enquanto `SEU-APP` não for trocado; `/plano-acao?inspecao=<id>` também abre o plano), pré-visualização e "Restaurar padrão"; campo vazio = padrão. Lógica em `src/lib/emailModelo.js` (compartilhada) e `configEmail`/`salvarModeloEmail`/`enviarEmailPA` em `server/functions/admin.js` |
| Admin › ScreenLogs | `src/routes/_authed/admin/logs.jsx` |
| ObterInspecaoEmAndamento | `inspecao.verificarEmAndamento` |
| InspecaoParcialTransaction / InspecaoTransaction / DeletarInspecaoParcialTransaction | `inspecao.salvarParcial` / `inspecao.finalizar` / `inspecao.descartarParcial` |
| FiltrarItemSgi_sp | `filtrarItensSgi` (scores.js) |
| PreencherPlanilhaSol / GRD_PreencherPlanilha | `admin.exportarPlanilha` (o FSD prevê descontinuar a planilha; Power BI pode ler direto do banco) |
| ObterInspecoesDosPreenchedores / VerificarRespVinculo / ObterInspecao_sp | `plano.listar` / checagem em `plano.obter` |
| PlanoDeAcaoTransaction / EditarPlanoDeAcaoTransaction | `plano.salvar` |
| ListarInspecoes / EditarInspecaoTransaction | `admin.listarInspecoes` / `admin.editarInspecao` |
| EnviarPAporAreaSelecionada / EnviarPAPorUnidadeMesAno / EnviarPAporMesAno / EnviarPAporTipoAno | `admin.enviarPAInspecao` / `admin.dispararSol` / `admin.dispararGrd` |
| RegistrarAtividade_sp | `registrarAtividade` (server/lib/log.js) |
| Tabelas Resp/Facilitador/Gestor/Lider/RespSgi × UnidadeAreaProcesso | Entidade única `Vinculo` (Programa + Papel) |
| Tabelas Evidencia / PlanoDeAcaoFoto / Assinatura (base64 no SQL) | URLs de arquivo em `Checklist[].Fotos`, `PlanoDeAcao.Fotos`, `Inspecao.AssinaturaUrl`. No **SGI** as evidências aceitam **qualquer tipo de arquivo** (até 25 MB; `FotosItem qualquerArquivo`); SOL/GRD/Plano de Ação só imagens. Arquivos que não são imagem/PDF são servidos só para download (`Content-Disposition: attachment`, `nosniff`, `CSP sandbox`) |

## Convenções

- Site e regras em JavaScript/JSX; TypeScript só em `rayfin/` (tabelas e funções do Fabric). `src/routeTree.gen.ts` é gerado — não editar.
- Textos da interface em português (pt-BR). Datas no formato `AAAA-MM-DD` no banco, exibidas como `DD/MM/AAAA`.
- Páginas com dados do usuário ficam em `src/routes/_authed/`.
