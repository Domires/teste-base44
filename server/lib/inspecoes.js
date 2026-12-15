// Equivalente das procedures de listagem: ObterInspecoesFiltroPAv2_sp (Admin) e
// ObterInspecoesFiltroPreenchimentoPA_sp (Plano de Ação). Calcula, para cada inspeção, a contagem de
// planos de ação Não Iniciados / Em Andamento / Finalizados, o prazo de preenchimento e se está em atraso.
//
// Consumo (Fabric): a contagem dos planos fica GRAVADA na própria inspeção (resumoPA → campos QtdNaoConformes,
// PANaoIniciados, PAEmAndamento, PAFinalizados, PAPendente), atualizada ao salvar a inspeção e ao salvar um plano.
// Assim as listagens leem só as colunas da inspeção (CAMPOS_LISTA), sem o checklist e sem os planos.
// Inspeção gravada antes desses campos: garantirResumos calcula e grava na primeira vez que ela aparece numa lista.
import { itensNaoConformes } from "../../src/lib/scores.js";
import { atualizarColunas, lerCampos } from "./leitura.js";
import { byId } from "./views.js";

export const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// Agendamentos e tipos (tabelas pequenas): prazo do plano de ação de cada inspeção
export async function carregarAgenda(sr) {
  const [agendamentos, tipos] = await Promise.all([sr.Agendamento.list(), sr.TipoDeInspecao.list()]);
  return { agendamentos, tipos };
}

// Colunas da inspeção que as listagens usam (resumirInspecao) — sem Checklist/Metricas
export const CAMPOS_RESUMO = ["QtdNaoConformes", "PANaoIniciados", "PAEmAndamento", "PAFinalizados", "PAPendente"];
export const CAMPOS_LISTA = [
  "Data", "Unidade", "Area", "Processo", "UnidadeAreaProcessoId", "TipoDeFormulario", "TipoDeInspecao", "Status", "ScoreTotal",
  "Atendimento", "Avaliador", "Inspetor1", "Auditor", "RespAcompanhamento", "Inativado", "EmAberto", "Disparado", "NormaDisciplina",
  ...CAMPOS_RESUMO,
];
const temResumo = (i) => i.QtdNaoConformes !== undefined && i.QtdNaoConformes !== null;

/** Resumo do Plano de Ação de uma inspeção (precisa do Checklist) a partir dos planos DELA. */
export function resumoPA(insp, planos = []) {
  const temPA = PROGRAMAS_COM_PA.includes(insp.TipoDeFormulario);
  const nc = itensNaoConformes(insp.TipoDeFormulario, insp.Checklist || []);
  const porItem = new Map(planos.map((p) => [String(p.ItemRef), p]));
  let naoIniciados = 0, emAndamento = 0, finalizados = 0;
  if (temPA) {
    for (const i of nc) {
      const p = porItem.get(String(i.Id));
      if (!p) naoIniciados++;
      else if (p.Status === "Finalizado") finalizados++;
      else emAndamento++;
    }
  }
  return {
    QtdNaoConformes: nc.length,
    PANaoIniciados: naoIniciados,
    PAEmAndamento: emAndamento,
    PAFinalizados: finalizados,
    PAPendente: temPA && naoIniciados + emAndamento > 0,
  };
}

/** Grava o resumo atualizado de uma inspeção (depois de salvar um plano). insp precisa do Checklist. */
export async function atualizarResumo(sr, insp) {
  const planos = await sr.PlanoDeAcao.filter({ InspecaoId: insp.id });
  const r = resumoPA(insp, planos);
  await atualizarColunas(sr.Inspecao, insp.id, r);
  return r;
}

// marca (fora do JSON) das inspeções cujo resumo foi calculado mas não gravado nesta chamada (prazo esgotado)
export const NAO_GRAVADO = Symbol("resumoNaoGravado");

/**
 * Completa o resumo das inspeções gravadas antes dos campos de resumo: lê o checklist e os planos SÓ dessas,
 * calcula e grava. A gravação para quando passa de "prazoMs" (a função do Fabric tem 240 s); as que sobrarem
 * voltam calculadas, marcadas com NAO_GRAVADO, e são gravadas nas próximas leituras.
 * Devolve a lista com o resumo em todas.
 */
export async function garantirResumos(sr, insps, { prazoMs = 60_000 } = {}) {
  const faltam = insps.filter((i) => !temResumo(i));
  if (!faltam.length) return insps;
  const resumos = new Map();
  for (let i = 0; i < faltam.length; i += 200) {
    const ids = faltam.slice(i, i + 200).map((x) => x.id);
    const [completas, planos] = await Promise.all([
      lerCampos(sr.Inspecao, { id: { $in: ids } }, ["TipoDeFormulario", "Checklist"]),
      sr.PlanoDeAcao.filter({ InspecaoId: { $in: ids } }),
    ]);
    for (const c of completas) resumos.set(c.id, resumoPA(c, planos.filter((p) => String(p.InspecaoId).toLowerCase() === String(c.id).toLowerCase())));
  }
  const inicio = Date.now();
  const gravadas = new Set();
  for (const i of faltam) {
    if (Date.now() - inicio > prazoMs) break;
    const r = resumos.get(i.id);
    if (r) {
      await atualizarColunas(sr.Inspecao, i.id, r);
      gravadas.add(i.id);
    }
  }
  return insps.map((i) => {
    if (temResumo(i)) return i;
    const out = { ...i, ...(resumos.get(i.id) || {}) };
    if (!gravadas.has(i.id)) Object.defineProperty(out, NAO_GRAVADO, { value: true });
    return out;
  });
}

export function agendamentoDaInspecao(insp, { agendamentos, tipos }) {
  const T = byId(tipos);
  const d = String(insp.Data || "").slice(0, 10);
  const ag = agendamentos.find((a) => {
    const t = T.get(a.TipoDeInspecaoId);
    return t && t.Programa === insp.TipoDeFormulario && a.InspecaoDtInicial <= d && a.InspecaoDtFinal >= d;
  });
  return ag ? { ...ag, Tipo: T.get(ag.TipoDeInspecaoId)?.Tipo } : null;
}

// Programas que têm Plano de Ação. O SGI (auditoria) não tem: suas não conformidades não entram nas contagens de PA.
export const PROGRAMAS_COM_PA = ["SOL", "GRD"];

// insp: com os campos de resumo (CAMPOS_LISTA, depois de garantirResumos); agenda: carregarAgenda()
export function resumirInspecao(insp, agenda, hoje = hojeISO()) {
  const temPA = PROGRAMAS_COM_PA.includes(insp.TipoDeFormulario);
  const naoIniciados = temPA ? Number(insp.PANaoIniciados) || 0 : 0;
  const emAndamento = temPA ? Number(insp.PAEmAndamento) || 0 : 0;
  const finalizados = temPA ? Number(insp.PAFinalizados) || 0 : 0;
  const ag = agendamentoDaInspecao(insp, agenda);
  const PreenchimentoDtFinal = ag?.PaDtFinal || null;
  return {
    InspecaoId: insp.id,
    Data: insp.Data,
    NomeUnidade: insp.Unidade,
    NomeArea: insp.Area,
    NomeProcesso: insp.Processo,
    UnidadeAreaProcessoId: insp.UnidadeAreaProcessoId,
    TipoDeFormulario: insp.TipoDeFormulario,
    TipoDeInspecao: ag?.Tipo || insp.TipoDeInspecao || "",
    InspecaoDtInicial: ag?.InspecaoDtInicial || null,
    InspecaoDtFinal: ag?.InspecaoDtFinal || null,
    PreenchimentoDtInicial: ag?.PaDtInicial || null,
    PreenchimentoDtFinal,
    TemPlanoDeAcao: temPA,
    ItensPANaoIniciados: naoIniciados,
    PlanoDeAcaoEmAndamento: emAndamento,
    PlanoDeAcaoFinalizado: finalizados,
    EmAtraso: !!(temPA && PreenchimentoDtFinal && hoje > PreenchimentoDtFinal && naoIniciados + emAndamento > 0),
    Status: insp.Status || "",
    ScoreTotal: insp.ScoreTotal ?? null,
    Atendimento: insp.Atendimento ?? null,
    Avaliador: insp.Avaliador || insp.Inspetor1 || insp.Auditor || "",
    RespAcompanhamento: insp.RespAcompanhamento || "",
    Inativado: !!insp.Inativado,
    EmAberto: !!insp.EmAberto,
    Disparado: !!insp.Disparado,
    NormaDisciplina: insp.NormaDisciplina || "",
  };
}

/**
 * Filtros: ano, mes (1..12), programa, status do PA (naoIniciado / emAndamento / finalizado).
 * Status do PA: se todos (ou nenhum) marcados, não filtra; senão mantém inspeções com pelo menos um item no status marcado.
 */
export function filtrarResumo(lista, f = {}) {
  const st = [f.naoIniciado, f.emAndamento, f.finalizado];
  const filtraStatus = st.some(Boolean) && !st.every(Boolean);
  return lista
    .filter((r) => {
      const [y, m] = String(r.Data || "").split("-").map(Number);
      if (f.ano && y !== Number(f.ano)) return false;
      if (f.mes && m !== Number(f.mes)) return false;
      if (f.programa && r.TipoDeFormulario !== f.programa) return false;
      if (filtraStatus) {
        return (f.naoIniciado && r.ItensPANaoIniciados > 0) || (f.emAndamento && r.PlanoDeAcaoEmAndamento > 0) || (f.finalizado && r.PlanoDeAcaoFinalizado > 0);
      }
      return true;
    })
    .sort((a, b) => String(b.Data).localeCompare(String(a.Data)));
}

// Monta o "documento" completo da inspeção (ObterInspecao_sp) com os planos de ação.
export async function inspecaoCompleta(sr, id) {
  const insp = await sr.Inspecao.get(id);
  const planos = await sr.PlanoDeAcao.filter({ InspecaoId: id });
  return { ...insp, Planos: planos };
}
