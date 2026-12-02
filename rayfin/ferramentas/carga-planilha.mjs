// Carga PONTUAL dos cadastros de PRD a partir da planilha exportada do sistema antigo (Power Apps / SQL),
// uma aba por tabela (ex.: cadastros_dimensoes.xlsx), direto no Fabric App publicado.
//
//   npm run carga:planilha -- cadastros_dimensoes.xlsx           converte e envia para o app (função cargaDados)
//   npm run carga:planilha -- cadastros_dimensoes.xlsx --sql     só gera rayfin/.temp/carga-planilha.sql
//   opções: --api <url> --chave <chave publicável>  (se não houver o rayfin/.env do deploy nesta pasta)
//
// O envio usa o login do Rayfin CLI e exige conta administradora do app. Ids que já existem no app são pulados:
// se cair no meio, rode de novo. Antes de enviar, os registros passam pelo mesmo adaptador das funções sobre um
// SQL emulado (mesmas tabelas e limites do app), então problemas de dados aparecem antes de gravar.
//
// Conversões feitas (tabelas antigas -> entidades do app):
//   Item -> ItemSol · ItemGrd · ItemSgi   (ids numéricos viram uuids fixos; a ordem do Id vira a Ordem do checklist)
//   TipoDeFornulario + TipoDeInspecao     -> TipoDeInspecao.Programa (SOL/GRD/SGI)
//   Resp/RespSgi/Facilitador/Gestor/Lider + "UnidadeAreaProcesso" -> Vinculo (Programa + Papel + dados da pessoa)
//   Agendamento.AnoDataInicial -> Ano; datas sem a hora
//   Criador/dtCriacao/dtEdicao -> created_by/created_date/updated_date
//   "None", "NULL" e células vazias -> vazio
// A aba ItemSgi veio com os textos de várias linhas quebrados em linhas novas da planilha; o script remonta cada
// questão (cada registro tem as 15 colunas do cabeçalho; só Area, Questao e Procedimento continuam na linha seguinte).
// ItemSgi.Area pode ter várias áreas separadas por ";" ou "Todas" (src/lib/scores.js › filtrarItensSgi).
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import lerPlanilha from "read-excel-file/node";
import { gerarCargaSql } from "./carga-comum.mjs";
import { enviarCarga } from "./enviar-carga.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const argv = process.argv.slice(2);
const opcao = (nome) => {
  const i = argv.indexOf(nome);
  return i >= 0 ? argv.splice(i, 2)[1] : undefined;
};
const api = opcao("--api");
const chave = opcao("--chave");
const soSql = argv.includes("--sql");
const [arqPlanilha = "cadastros_dimensoes.xlsx"] = argv.filter((a) => !a.startsWith("--"));
const origem = path.resolve(arqPlanilha);
const destino = path.join(RAIZ, "rayfin", ".temp", "carga-planilha.sql");

const abas = Object.fromEntries((await lerPlanilha(origem)).map((a) => [a.sheet, a.data]));
const problemas = [];

// ---------- leitura ----------
const vazio = (v) => v === null || v === undefined || (typeof v === "string" && ["", "none", "null"].includes(v.trim().toLowerCase()));
const texto = (v) => (vazio(v) ? undefined : v instanceof Date ? v.toISOString() : String(v).trim());
function tabela(nome, obrigatoria = true) {
  const dados = abas[nome];
  if (!dados) {
    if (obrigatoria) throw new Error(`Aba "${nome}" não encontrada na planilha.`);
    return [];
  }
  const [cab, ...linhas] = dados;
  return linhas
    .filter((l) => l.some((c) => !vazio(c)))
    .map((l) => Object.fromEntries(cab.map((c, i) => [String(c).trim(), l[i]])));
}

// datas: "2024-01-01T00:00:00" (texto) ou Date
const dataHora = (v) => {
  if (vazio(v)) return undefined;
  if (v instanceof Date) return v.toISOString();
  const s = String(v).trim();
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s) ? `${s.slice(0, 19)}.000Z` : /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00.000Z` : undefined;
};
const data = (v) => dataHora(v)?.slice(0, 10);
const meta = (r) => {
  const criado = dataHora(r.dtCriacao);
  return { created_by: texto(r.Criador), created_date: criado, updated_date: dataHora(r.dtEdicao) || criado };
};
// uuid fixo para ids numéricos do sistema antigo (mesma entrada -> mesmo uuid)
const uuidFixo = (entidade, id) => {
  const h = createHash("sha1").update(`sol-grd-sgi:${entidade}:${id}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const id = (v) => String(v).trim().toLowerCase();
const porIdNumerico = (a, b) => Number(a.Id) - Number(b.Id);

// ---------- ItemSgi: remonta as linhas quebradas ----------
function itensSgiRemontados() {
  const [cab, ...linhas] = abas.ItemSgi;
  const N = cab.length;
  const continua = new Set(["Id", "Area", "Questao", "Procedimento", "NormaDisciplina"].map((c) => cab.indexOf(c)));
  const regs = [];
  let atual = null;
  for (const bruta of linhas) {
    const l = [...bruta];
    while (l.length && (l[l.length - 1] === null || l[l.length - 1] === undefined)) l.pop();
    const cel = l.map((c) => (c === null || c === undefined ? "" : String(c)));
    if (!cel.length) continue;
    if (!atual || atual.length >= N) {
      if (atual) regs.push(atual);
      atual = cel;
    } else if (continua.has(atual.length - 1)) {
      atual[atual.length - 1] += `\n${cel[0]}`;
      atual.push(...cel.slice(1));
    } else {
      atual.push(...cel);
    }
  }
  if (atual) regs.push(atual);
  const ruins = regs.filter((r) => r.length !== N || !/^\d+$/.test(r[0].trim()));
  if (ruins.length) throw new Error(`ItemSgi: ${ruins.length} registro(s) não puderam ser remontados (ex.: Id "${String(ruins[0][0]).slice(0, 40)}").`);
  const limpo = (s) => s.replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
  return regs.map((r) => Object.fromEntries(cab.map((c, i) => [String(c).trim(), vazio(r[i]) ? null : limpo(r[i])])));
}

// ---------- conversão ----------
const unidades = tabela("Unidade").map((r) => ({ id: id(r.Id), Nome: texto(r.Nome), Sigla: texto(r.Sigla), Escopo: texto(r.Escopo), GestorIndustrial: texto(r.GestorIndustrial), ...meta(r) }));
const areas = tabela("Area").map((r) => ({ id: id(r.Id), Nome: texto(r.Nome), Sigla: texto(r.Sigla), ...meta(r) }));
const processos = tabela("Processo").map((r) => ({ id: id(r.Id), Nome: texto(r.Nome), ...meta(r) }));
const locais = tabela("UnidadeAreaProcesso").map((r) => ({ id: id(r.Id), UnidadeId: id(r.UnidadeId), AreaId: id(r.AreaId), ProcessoId: id(r.ProcessoId) }));

const formularios = new Map(tabela("TipoDeFornulario", false).concat(tabela("TipoDeFormulario", false)).map((r) => [id(r.Id), texto(r.Tipo)]));
const tipos = tabela("TipoDeInspecao").map((r) => {
  const programa = formularios.get(id(r.TipoDeFormularioId));
  if (!["SOL", "GRD", "SGI"].includes(programa)) problemas.push(`TipoDeInspecao "${texto(r.Tipo)}": formulário desconhecido (${r.TipoDeFormularioId}).`);
  return { id: id(r.Id), Tipo: texto(r.Tipo), Descricao: texto(r.Descricao), Programa: programa, ...meta(r) };
});
const agendamentos = tabela("Agendamento").map((r) => ({
  id: id(r.Id), TipoDeInspecaoId: id(r.TipoDeInspecaoId), Ano: Number(texto(r.AnoDataInicial)) || Number(data(r.InspecaoDtInicial)?.slice(0, 4)),
  InspecaoDtInicial: data(r.InspecaoDtInicial), InspecaoDtFinal: data(r.InspecaoDtFinal), PaDtInicial: data(r.PaDtInicial), PaDtFinal: data(r.PaDtFinal),
}));
const pilares = tabela("Pilar").map((r) => ({ id: id(r.Id), Nome: texto(r.Nome), Descricao: texto(r.Descricao), Ordem: Number(/\d+/.exec(String(r.Nome))?.[0]) || undefined, ...meta(r) }));

const itensSol = tabela("Item").sort(porIdNumerico).map((r, i) => ({
  id: uuidFixo("ItemSol", r.Id), Ordem: i + 1, Requisito: texto(r.Requisito), Categoria: texto(r.Categoria), Subcategoria: texto(r.Subcategoria), Ativo: true, ...meta(r),
}));
const itensGrd = tabela("ItemGrd").sort(porIdNumerico).map((r, i) => ({
  id: uuidFixo("ItemGrd", r.Id), Ordem: i + 1, Requisito: texto(r.Requisito), NmrRequisito: texto(r.NmrRequisito), NmrSubRequisito: texto(r.NmrSubRequisito),
  PilarId: id(r.PilarId), Ativo: true, ...meta(r),
}));
const itensSgi = itensSgiRemontados().sort(porIdNumerico).map((r, i) => ({
  id: uuidFixo("ItemSgi", r.Id), Ordem: i + 1, Area: texto(r.Area)?.replace(/\s+/g, " ").replace(/\s*;\s*/g, ";"), Questao: texto(r.Questao), Procedimento: texto(r.Procedimento),
  ISO9001: texto(r.ISO9001), ISO14001: texto(r.ISO14001), ISO45001: texto(r.ISO45001), LOTOTO: texto(r.LOTOTO), PROCESSO: texto(r.PROCESSO), CAPA: texto(r.CAPA),
  Ativo: true, ...meta(r),
}));

const pessoa = (r) => ({ id: id(r.Id), Nome: texto(r.Nome), Email: texto(r.Email), Cargo: texto(r.Cargo), ...meta(r) });
const inspetores = tabela("Inspetor").map((r) => ({ id: id(r.Id), Nome: texto(r.Nome), Email: texto(r.Email), AreaId: texto(r.AreaId) && id(r.AreaId), ...meta(r) }));
const auditores = tabela("Auditor").map((r) => ({ ...pessoa(r), Tipo: texto(r.Tipo) }));
const responsaveis = tabela("Responsavel").map(pessoa);
const responsaveisSgi = tabela("ResponsavelSgi").map(pessoa);
const facilitadores = tabela("Facilitador").map(pessoa);
const gestores = tabela("Gestor").map(pessoa);
const lideres = tabela("Lider").map(pessoa);

// vínculos local x pessoa (tabelas de ligação do sistema antigo)
const vinculos = [];
const vistos = new Set();
for (const [aba, col, pessoas, programa, papel] of [
  ["RespUnidadeAreaProcesso", "ResponsavelId", responsaveis, "SOL", "Responsável"],
  ["FacilitadorUnidadeAreaProcesso", "FacilitadorId", facilitadores, "SOL", "Facilitador"],
  ["GestorUnidadeAreaProcesso", "GestorId", gestores, "GRD", "Gestor"],
  ["LiderUnidadeAreaProcesso", "LiderId", lideres, "GRD", "Líder"],
  ["RespSgiUnidadeAreaProcesso", "ResponsavelSgiId", responsaveisSgi, "SGI", "Responsável SGI"],
]) {
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  for (const r of tabela(aba)) {
    const p = porId.get(id(r[col]));
    if (!p) {
      problemas.push(`${aba}: pessoa ${r[col]} não encontrada — vínculo ignorado.`);
      continue;
    }
    const chave = `${papel}|${id(r.UnidadeAreaProcessoId)}|${p.id}`;
    if (vistos.has(chave)) {
      problemas.push(`${aba}: vínculo repetido (${p.Nome} no local ${r.UnidadeAreaProcessoId}) — mantido só um.`);
      continue;
    }
    vistos.add(chave);
    vinculos.push({ id: id(r.Id), UnidadeAreaProcessoId: id(r.UnidadeAreaProcessoId), Programa: programa, Papel: papel, PessoaId: p.id, Nome: p.Nome, Email: p.Email, Cargo: p.Cargo });
  }
}

// ---------- conferências ----------
const ids = (lista) => new Set(lista.map((x) => x.id));
const conferir = (rotulo, lista, campo, alvo) => {
  const ok = ids(alvo);
  const n = lista.filter((x) => x[campo] && !ok.has(x[campo])).length;
  if (n) problemas.push(`${rotulo}: ${n} registro(s) com ${campo} inexistente.`);
};
conferir("UnidadeAreaProcesso", locais, "UnidadeId", unidades);
conferir("UnidadeAreaProcesso", locais, "AreaId", areas);
conferir("UnidadeAreaProcesso", locais, "ProcessoId", processos);
conferir("ItemGrd", itensGrd, "PilarId", pilares);
conferir("Inspetor", inspetores, "AreaId", areas);
conferir("Agendamento", agendamentos, "TipoDeInspecaoId", tipos);
conferir("Vinculo", vinculos, "UnidadeAreaProcessoId", locais);
for (const [rotulo, lista] of [["Inspetor", inspetores], ["Auditor", auditores], ["Responsável", responsaveis], ["Responsável SGI", responsaveisSgi], ["Facilitador", facilitadores], ["Gestor", gestores], ["Líder", lideres]]) {
  const cont = {};
  for (const p of lista) if (p.Email) cont[p.Email.toLowerCase()] = (cont[p.Email.toLowerCase()] || 0) + 1;
  for (const [e, n] of Object.entries(cont)) if (n > 1) problemas.push(`${rotulo}: e-mail ${e} aparece ${n} vezes (todos foram mantidos).`);
}
{
  const cont = {};
  for (const l of locais) {
    const k = `${l.UnidadeId}|${l.AreaId}|${l.ProcessoId}`;
    cont[k] = (cont[k] || 0) + 1;
  }
  const rep = Object.values(cont).filter((n) => n > 1).length;
  if (rep) problemas.push(`UnidadeAreaProcesso: ${rep} combinação(ões) Unidade/Área/Processo repetida(s) (todas mantidas).`);
}

// ---------- SQL ----------
const cargas = [
  ["Unidade", unidades], ["Area", areas], ["Processo", processos], ["UnidadeAreaProcesso", locais],
  ["TipoDeInspecao", tipos], ["Agendamento", agendamentos], ["Pilar", pilares],
  ["ItemSol", itensSol], ["ItemGrd", itensGrd], ["ItemSgi", itensSgi],
  ["Inspetor", inspetores], ["Auditor", auditores], ["Responsavel", responsaveis], ["ResponsavelSgi", responsaveisSgi],
  ["Facilitador", facilitadores], ["Gestor", gestores], ["Lider", lideres], ["Vinculo", vinculos],
];
const r = await gerarCargaSql(RAIZ, cargas, { destino, titulo: `Carga de PRD a partir de ${path.basename(origem)}`, criadoPor: "carga-prd" });

console.log(`\nRegistros por tabela:`);
for (const [t, n] of r.tabelas) console.log(`  ${t.padEnd(22)} ${n}`);
console.log(`  ${"TOTAL".padEnd(22)} ${r.total}`);
if (problemas.length || r.avisos.length) {
  console.log(`\nAvisos (${problemas.length + r.avisos.length}):`);
  for (const p of [...problemas, ...r.avisos]) console.log(`  - ${p}`);
}
if (soSql) {
  console.log(`\nScript gerado: ${destino}`);
} else {
  try {
    const e = await enviarCarga(RAIZ, cargas, { api, chave });
    console.log(`\nCarga concluída: ${e.inseridos} registro(s) gravado(s)${e.jaExistiam ? `, ${e.jaExistiam} já existiam` : ""}.`);
  } catch (err) {
    console.error(`\nA carga parou: ${err.message}\nO que já foi gravado fica no app; rode o mesmo comando de novo para continuar.`);
    process.exitCode = 1;
  }
}
