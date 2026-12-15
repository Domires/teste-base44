# Otimização do consumo de capacidade (CU) — branch `fabric`

Anotações da revisão feita em 15/12/2026: o que foi pedido, o que foi feito, quanto ganhou e o que ficou de fora.
A explicação de como o app lê os dados agora está em [`FABRIC.md`](../FABRIC.md), seção "Consumo de capacidade (CU)".

## O que foi pedido
1. Admin › Inspeções: trazer só o **mês e ano atuais** por padrão, já selecionados nos filtros, com **mês e ano
   obrigatórios**, para a tela sempre buscar um mês só.
2. **Filtrar no SQL** em vez de ler tudo e filtrar em memória.
3. **Guardar o resumo do Plano de Ação na própria inspeção**, para as listas não lerem checklist e planos.
4. **Planos só das inspeções listadas** (não mais a tabela inteira de planos a cada lista).
5. **Indicadores** contados no banco (`COUNT`/`GROUP BY`).
6. **Custo fixo por chamada** (perfil do usuário): só se não piorasse o consumo.
7. **Cache no navegador**: só se não piorasse o consumo; incluindo **fotos e arquivos** (verificar se já cacheava).
8. **Medir o ganho** antes de implementar.

## Como foi medido
`npm run medir:fabric` (arquivo `tests/fabric/medir-consumo.mjs`): roda as funções do Fabric, empacotadas como no
deploy, sobre o SQL emulado com um volume sintético e conta, por chamada, as **consultas**, as **linhas lidas** e os
**KB lidos**. Volume por ano: 66 locais × (SOL mensal + 3 GRD + 1 SGI) ≈ 1.050 inspeções, 31–40 itens cada,
cerca de 20% não conformes, 70% delas com plano de ação.

Os números comparam versões do código; não são o CU exato do Fabric (que depende também do tempo de execução das
funções e do plano do SQL). O consumo real aparece no app **Fabric Capacity Metrics**.

### Resultado: 3 anos de histórico (3.168 inspeções, 102.960 itens de checklist, 13.091 planos)
| Tela / chamada | Antes: consultas · linhas · KB | Depois: consultas · linhas · KB |
| --- | --- | --- |
| Admin › Início (indicadores) | 273 · 120.666 · 48.284 | 10 · 1.161 · 27 |
| Admin › Inspeções (antes: ano inteiro; depois: mês) | 268 · 120.584 · 48.266 | 3 · 73 · 17 |
| Admin › Planilha SOL do mês | 174 · 75.425 · 29.981 | 7 · 2.080 · 829 |
| Plano de Ação › lista (preenchedor com 3 locais) | 203 · 88.533 · 34.365 | 3 · 116 · 28 |
| Plano de Ação › abrir uma inspeção | 38 · 13.148 · 4.400 | 7 · 47 · 17 |
| Inspeção › minhas em aberto | 14 · 3.103 · 1.437 | 10 · 2.964 · 1.366 |
| Inspeção › tela de seleção | 9 · 119 · 21 | 9 · 119 · 21 (no navegador, fica 10 min em cache) |
| Perfil: 10 chamadas seguidas do mesmo usuário | 40 · 100 · 25 | 0 · 0 · 0 (só a 1ª chamada em 60 s consulta: 4) |

### Resultado: 1 ano de histórico (1.056 inspeções)
| Tela / chamada | Antes | Depois |
| --- | --- | --- |
| Admin › Início (indicadores) | 100 · 40.409 · 16.158 | 10 · 398 · 10 |
| Admin › Inspeções | 95 · 40.327 · 16.140 | 3 · 74 · 18 |
| Plano de Ação › lista | 72 · 29.606 · 11.493 | 3 · 44 · 10 |
| Plano de Ação › abrir uma inspeção | 20 · 4.461 · 1.493 | 7 · 47 · 17 |

**Leitura dos números:** antes, cada tela lia o histórico inteiro (o custo crescia todo ano, mesmo com os mesmos
usuários). Depois, Admin › Inspeções e Plano de Ação leem o mesmo tanto com 1 ou 3 anos de dados (cerca de 17–28 KB),
e os Indicadores crescem só com o número de datas com plano pendente. Nas telas principais, a leitura caiu mais de 99%.

**Dados antigos (primeiro acesso depois do deploy):** com 3 anos de inspeções sem o resumo, a primeira abertura de
Admin › Início lê tudo uma vez (279 · 121.900 · 46.651, igual a antes) e grava o resumo de todas; a segunda já fica em
10 · 1.161 · 27.

## O que foi feito
| Pedido | Onde |
| --- | --- |
| Mês/ano obrigatórios, começando no mês atual | `src/components/FiltrosInspecoes.jsx` (`periodoObrigatorio`, `filtroMesAtual`), `src/routes/_authed/admin/inspecoes.jsx`; regra `admin.listarInspecoes` recusa sem mês/ano ("Informe o mês e o ano.") |
| Filtrar no SQL | `admin.listarInspecoes` (mês), `plano.listar` (locais do usuário e período), `admin.dispararSol` (mês e unidade), `admin.dispararGrd` (janela do agendamento), `admin.exportarPlanilha` (ano/mês). A camada SQL também passou a aplicar o limite no próprio SQL quando o filtro é todo traduzível (ex.: "minhas em aberto") |
| Ler só as colunas necessárias | `filtrarCampos` em `rayfin/functions/src/sqlEntidades.ts`, usado por `lerCampos` (`server/lib/leitura.js`): listas sem checklist/métricas/planos |
| Resumo do PA na inspeção | Campos `QtdNaoConformes`, `PANaoIniciados`, `PAEmAndamento`, `PAFinalizados`, `PAPendente` (`rayfin/data/Inspecao.ts`, `base44/entities/Inspecao.jsonc`); gravados em `inspecao.salvarParcial/finalizar` e `plano.salvar` (`resumoPA`, `atualizarResumo` em `server/lib/inspecoes.js`) |
| Inspeções antigas (sem resumo) | `garantirResumos`: na primeira vez que aparecem numa lista, lê o checklist e os planos só delas, calcula e grava |
| Planos só das inspeções listadas | `carregarBase` (lia todos os planos) virou `carregarAgenda` (só agendamentos e tipos); os planos entram pelo resumo |
| Indicadores no banco | `admin.indicadores` com `agrupar` (`SUM ... GROUP BY`) e `contar` (`COUNT(*)`) |
| Custo fixo por chamada | Cache de 60 s por instância da função (`rayfin/functions/src/contexto.ts`), limpo na hora quando a instância grava em Usuarios/Inspetor/Auditor/Vinculo. Só memória: não aumenta consultas |
| Cache no navegador | Cadastros 10 min (`src/router.jsx`), invalidados ao gravar cadastros, pilares e vínculos |
| Cache de fotos e arquivos | **Já havia** cache, mas só dos endereços `blob:` durante a sessão da página (recarregar baixava tudo de novo). Agora o arquivo fica no Cache API do navegador (`src/api/cacheArquivos.js`, cópia do app base): baixa uma vez só, entre recarregamentos e abas, até 200 MB; o arquivo enviado já entra no cache; sair do app apaga |

Testes novos em `tests/e2e-api.mjs`: listar sem mês é recusado; listar traz só o mês pedido; inspeção sem resumo é
calculada na listagem, gravada e contada nos indicadores. Em `tests/e2e-interface.mjs`: Mês e Ano começam no mês atual
e não têm "Todos". `npm run test:fabric` e `npm run test:e2e` passam.

## Comportamentos que mudaram
- **Admin › Inspeções** mostra um mês por vez (antes: o ano inteiro por padrão, com opção "Todos").
- **Planilha SOL/GRD** (botões da mesma tela) exporta o mês/ano filtrado.
- **Mudança de perfil** (virar admin, cadastro de inspetor, novo vínculo): na mesma instância da função vale na hora;
  em outra instância pode levar até 60 s.
- **Admin › Diagnóstico** chama a listagem com o mês atual.

## Deploy
1. `npm run rayfin -- up`: cria as 5 colunas novas (opcionais) na tabela `Inspecaos`; não mexe nos dados.
2. Nada a rodar à mão: o resumo das inspeções antigas é calculado e gravado na primeira vez que cada uma aparece numa
   lista. A **primeira abertura de Admin › Início** depois do deploy grava o resumo de todas (custa uma vez o mesmo que
   a tela custava antes); se passar de 60 s, o resto é contado em memória e gravado na abertura seguinte.

## Ficou de fora (de propósito)
- **Plano de Ação › lista** continua sem mês obrigatório: o preenchedor precisa ver planos pendentes de meses
  anteriores. Ela já lê só os locais do usuário, então o volume é pequeno.
- **Inspeção › minhas em aberto** ainda lê o checklist das inspeções em aberto do usuário (para "respondidos/total").
  É limitado a 30 abertas + 60 SGI do ano; daria para gravar esses números na inspeção se um dia pesar.
- **API de dados e dynamic claims**: não reduzem o consumo neste app (ver a análise na conversa de 15/12/2026).
- **Segredo `ADMINS_INICIAIS`**: continua gravando `role: admin` em Usuarios (tirar alguém do segredo não tira o admin).
  Não fazia parte deste pedido.
- **`externalEntraExchange: true`** no `rayfin.yml`: segue ligado; pode voltar a `false` depois da carga.
