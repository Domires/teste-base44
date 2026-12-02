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
  adminIndicadores: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminListarInspecoes: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminObterInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminEditarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminInativarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDescartarEmAberto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminEnviarPAInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminAreasSemResponsaveis: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDispararSol: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDispararGrd: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminObterConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminSalvarConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminSalvarModeloEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminSalvarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminRemoverCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminImportarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminImportarVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDadosVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminVincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDesvincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminVincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminDesvincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminListarAgendamentos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminSalvarAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminLimparAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminExportarPlanilha: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminListarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminSalvarUsuario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminImportarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  adminRemoverUsuario: {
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
};
