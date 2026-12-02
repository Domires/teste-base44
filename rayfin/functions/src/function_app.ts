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
  "inspecao_dadosSelecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.dadosSelecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_verificarEmAndamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.verificarEmAndamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_abrirFormulario",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.abrirFormulario", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_salvarParcial",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.salvarParcial", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_finalizar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.finalizar", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_descartarParcial",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.descartarParcial", dados, userAgent, ctx),
  [],
);

udf.func(
  "inspecao_minhasEmAberto",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("inspecao.minhasEmAberto", dados, userAgent, ctx),
  [],
);

udf.func(
  "plano_listar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.listar", dados, userAgent, ctx),
  [],
);

udf.func(
  "plano_obter",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.obter", dados, userAgent, ctx),
  [],
);

udf.func(
  "plano_salvar",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("plano.salvar", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_indicadores",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.indicadores", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_listarInspecoes",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarInspecoes", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_obterInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.obterInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_editarInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.editarInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_inativarInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.inativarInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_descartarEmAberto",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.descartarEmAberto", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_enviarPAInspecao",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.enviarPAInspecao", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_areasSemResponsaveis",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.areasSemResponsaveis", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_dispararSol",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dispararSol", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_dispararGrd",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dispararGrd", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_obterConfigEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.obterConfigEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_salvarConfigEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarConfigEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_salvarModeloEmail",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarModeloEmail", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_salvarCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_removerCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.removerCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_importarCadastro",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarCadastro", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_importarVinculos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarVinculos", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_dadosVinculos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.dadosVinculos", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_vincularLocal",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.vincularLocal", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_desvincularLocal",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.desvincularLocal", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_vincularPessoa",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.vincularPessoa", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_desvincularPessoa",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.desvincularPessoa", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_listarAgendamentos",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarAgendamentos", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_salvarAgendamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarAgendamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_limparAgendamento",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.limparAgendamento", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_exportarPlanilha",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.exportarPlanilha", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_listarUsuarios",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.listarUsuarios", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_salvarUsuario",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.salvarUsuario", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_importarUsuarios",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("admin.importarUsuarios", dados, userAgent, ctx),
  [],
);

udf.func(
  "admin_removerUsuario",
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
