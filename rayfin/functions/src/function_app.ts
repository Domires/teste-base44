// ARQUIVO GERADO por scripts/gerar.mjs — não edite (altere src/lib/fns.js e rode "npm run build").
//
// Funções do Fabric App. Cada uma recebe os dados em JSON (texto) e devolve JSON com { ok, data } ou
// { ok: false, status, message }; a regra de negócio é a mesma do servidor local (server/functions/*.js),
// executada por src/executar.ts com o acesso a dados de src/sqlEntidades.ts.
import { UserDataFunctions, type RayfinContext, type WithSql } from "@microsoft/fabric-user-data-functions";
import { executar } from "./executar.js";

const udf = new UserDataFunctions();

udf.func(
  "contexto",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("contexto", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoDadosSelecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.dadosSelecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoVerificarEmAndamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.verificarEmAndamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoAbrirFormulario",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.abrirFormulario", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoSalvarParcial",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.salvarParcial", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoFinalizar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.finalizar", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoDescartarParcial",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.descartarParcial", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecaoMinhasEmAberto",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.minhasEmAberto", dados, userAgent, ctx),
  [],
);

udf.func(
  "planoListar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.listar", dados, userAgent, ctx),
  [],
);

udf.func(
  "planoObter",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.obter", dados, userAgent, ctx),
  [],
);

udf.func(
  "planoSalvar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.salvar", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoIndicadores",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.indicadores", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoListarInspecoes",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarInspecoes", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoObterInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.obterInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoEditarInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.editarInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoInativarInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.inativarInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDescartarEmAberto",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.descartarEmAberto", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoEnviarPAInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.enviarPAInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoAreasSemResponsaveis",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.areasSemResponsaveis", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDispararSol",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dispararSol", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDispararGrd",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dispararGrd", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoObterConfigEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.obterConfigEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarConfigEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarConfigEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarModeloEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarModeloEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarEndpointEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarEndpointEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoTestarEndpointEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.testarEndpointEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoRemoverCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.removerCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoImportarCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoImportarVinculos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarVinculos", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDadosVinculos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dadosVinculos", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoVincularLocal",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.vincularLocal", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDesvincularLocal",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.desvincularLocal", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoVincularPessoa",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.vincularPessoa", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoDesvincularPessoa",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.desvincularPessoa", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoListarAgendamentos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarAgendamentos", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarAgendamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarAgendamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoLimparAgendamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.limparAgendamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoExportarPlanilha",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.exportarPlanilha", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoListarUsuarios",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarUsuarios", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoSalvarUsuario",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarUsuario", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoImportarUsuarios",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarUsuarios", dados, userAgent, ctx),
  [],
);

udf.func(
  "gestaoRemoverUsuario",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.removerUsuario", dados, userAgent, ctx),
  [],
);

udf.func(
  "usuarioAtual",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("usuarioAtual", dados, userAgent, ctx),
  [],
);

udf.func(
  "entidadesListar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("entidadesListar", dados, userAgent, ctx),
  [],
);

udf.func(
  "diagnostico",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("diagnostico", dados, userAgent, ctx),
  [],
);

udf.func(
  "cargaDados",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("cargaDados", dados, userAgent, ctx),
  [],
);
