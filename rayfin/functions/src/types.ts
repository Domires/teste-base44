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
  inspecao_dadosSelecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_verificarEmAndamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_abrirFormulario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_salvarParcial: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_finalizar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_descartarParcial: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  inspecao_minhasEmAberto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  plano_listar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  plano_obter: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  plano_salvar: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_indicadores: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_listarInspecoes: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_obterInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_editarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_inativarInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_descartarEmAberto: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_enviarPAInspecao: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_areasSemResponsaveis: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_dispararSol: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_dispararGrd: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_obterConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_salvarConfigEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_salvarModeloEmail: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_salvarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_removerCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_importarCadastro: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_importarVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_dadosVinculos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_vincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_desvincularLocal: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_vincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_desvincularPessoa: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_listarAgendamentos: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_salvarAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_limparAgendamento: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_exportarPlanilha: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_listarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_salvarUsuario: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_importarUsuarios: {
    input: { dados: string; userAgent: string };
    output: string;
  };
  admin_removerUsuario: {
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
