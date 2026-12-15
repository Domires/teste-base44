/**
 * Function schema types for RayfinClient.
 *
 * AUTO-GENERATED — do not edit manually.
 * Re-generated automatically when function source files change.
 *
 * If this file is not updating automatically, run:
 *   rayfin dev functions apply
 *
 * The schema is a closed object type: only the function names listed
 * below are accepted by RayfinClient.functions.<name>.invoke(...).
 * Adding, renaming, or changing the signature of a udf.func() call
 * regenerates this file and surfaces type errors at every consumer.
 *
 * IMPORTANT: This file must NOT import any Node.js packages — it is
 * resolved by the frontend app's TypeScript compiler.
 */

export type AppFunctionsSchema = {
  contexto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoDadosSelecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoVerificarEmAndamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoAbrirFormulario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoSalvarParcial: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoFinalizar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoDescartarParcial: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecaoMinhasEmAberto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  planoListar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  planoObter: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  planoSalvar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoIndicadores: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoListarInspecoes: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoObterInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoEditarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoInativarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDescartarEmAberto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoEnviarPAInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoAreasSemResponsaveis: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDispararSol: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDispararGrd: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoObterConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarModeloEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarEndpointEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoTestarEndpointEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoRemoverCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoImportarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoImportarVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDadosVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoVincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDesvincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoVincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoDesvincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoListarAgendamentos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoLimparAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoExportarPlanilha: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoListarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoSalvarUsuario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoImportarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  gestaoRemoverUsuario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  usuarioAtual: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  entidadesListar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  diagnostico: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  cargaDados: {
    input: { dados: string; userAgent: string };
    output: string;
  };
};
