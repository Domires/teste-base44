// Mede quanto cada tela lê do banco do Fabric App, SEM deploy: roda as funções do Fabric (empacotadas com esbuild,
// como em tests/fabric/servidor.mjs) sobre o SQL emulado, com um volume de dados sintético e realista,
// e conta por chamada: consultas SQL, linhas lidas e bytes lidos.
//
// No Fabric o consumo de CU do banco cresce com o número de consultas e com o volume lido; estes números servem
// para COMPARAR versões do código (antes/depois de uma mudança), não para prever o CU exato.
//
// Uso: npm run medir:fabric [-- --anos 3 --json saida.json]
//   --anos N   anos de histórico gerados (padrão 3; cerca de 1.250 inspeções por ano)
//   --json F   grava o resultado em F (para comparar depois)
//   --sem-resumo  gera as inspeções sem os campos de resumo do PA (como as gravadas antes deles): mede o custo da
//                 primeira leitura depois do deploy, que calcula e grava o resumo
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import { criarSqlEmulado } from "../../rayfin/ferramentas/sqlEmulado.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (n, padrao) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : padrao;
};
const ANOS = Number(arg("anos", 3));
const SAIDA_JSON = arg("json", null);
const SEM_RESUMO = process.argv.includes("--sem-resumo");
const PASTA = mkdtempSync(path.join(os.tmpdir(), "sol-grd-sgi-medir-"));

// ---------- 1) funções do Fabric empacotadas ----------
const saida = path.join(PASTA, "funcoes-fabric.mjs");
await build({
  stdin: {
    contents: `export { executar } from "./rayfin/functions/src/executar.ts";\nexport { criarEntidades } from "./rayfin/functions/src/sqlEntidades.ts";`,
    resolveDir: RAIZ,
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile: saida,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "error",
});
const { executar, criarEntidades } = await import(pathToFileURL(saida).href);

// ---------- 2) cadastros do seed (mesmos do servidor local) ----------
const local = path.join(PASTA, "local");
const r = spawnSync(process.execPath, ["server/seed.js"], { cwd: RAIZ, env: { ...process.env, DATA_DIR: local }, encoding: "utf8" });
if (r.status !== 0) throw new Error(`seed falhou: ${r.stderr}`);
const sql = await criarSqlEmulado(RAIZ);
const sr = criarEntidades(sql, "seed");
const db = new DatabaseSync(path.join(local, "app.db"));
const cad = {};
for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'e_%'").all()) {
  const entidade = name.slice(2);
  cad[entidade] = db.prepare(`SELECT * FROM ${name}`).all().map((x) => ({ ...JSON.parse(x.data), id: x.id, created_date: x.created_date, updated_date: x.updated_date, created_by: x.created_by }));
  if (cad[entidade].length) await sr[entidade].importar(cad[entidade]);
}
db.close();

// ---------- 3) volume sintético (reprodutível) ----------
let semente = 20261215;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
const sorteio = (l) => l[Math.floor(rnd() * l.length)];
const hoje = new Date().toISOString().slice(0, 10);
const ANO = Number(hoje.slice(0, 4));
const MES = Number(hoje.slice(5, 7));
const U = new Map(cad.Unidade.map((x) => [x.id, x]));
const A = new Map(cad.Area.map((x) => [x.id, x]));
const P = new Map(cad.Processo.map((x) => [x.id, x]));
const locais = cad.UnidadeAreaProcesso;
const pilares = cad.Pilar;
const itensSgi = Array.from({ length: 40 }, (_, i) => ({ ...cad.ItemSgi[i % cad.ItemSgi.length], id: randomUUID() }));
const RESP = { SOL: "Responsavel", GRD: "Lider", SGI: "ResponsavelSgi" };

// pessoas vinculadas: cada local tem um responsável por programa (o preenchedor de demonstração já tem 3 locais)
const emailDoLocal = new Map();
const vinculos = [];
locais.forEach((l, i) => {
  for (const programa of ["SOL", "GRD", "SGI"]) {
    const email = i < 3 ? "preenchedor@sol.local" : `resp${i}.${programa.toLowerCase()}@sol.local`;
    emailDoLocal.set(`${l.id}|${programa}`, email);
    if (i >= 3) vinculos.push({ id: randomUUID(), UnidadeAreaProcessoId: l.id, Programa: programa, Papel: { SOL: "Responsável", GRD: "Líder", SGI: "Responsável SGI" }[programa], PessoaId: randomUUID(), Nome: email, Email: email, Cargo: "Supervisor" });
  }
});
await sr.Vinculo.importar(vinculos);

const dataNoMes = (ano, mes) => `${ano}-${String(mes).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`;
const inspecoes = [];
const planos = [];
function nova(programa, data, local) {
  const u = U.get(local.UnidadeId), a = A.get(local.AreaId), pr = P.get(local.ProcessoId);
  const id = randomUUID();
  const respostasNao = programa === "SGI" ? ["Não Conformidade Maior", "Não Conformidade Menor"] : ["Não"];
  const base = programa === "SOL" ? cad.ItemSol : programa === "GRD" ? cad.ItemGrd : itensSgi;
  const Checklist = base.map((it) => {
    const nc = rnd() < 0.2;
    const resposta = programa === "SGI" ? (nc ? sorteio(respostasNao) : "Conforme") : nc ? "Não" : "Sim";
    return {
      Id: it.id, Requisito: it.Requisito || it.Questao || "", Questao: it.Questao, Categoria: it.Categoria, Subcategoria: it.Subcategoria,
      PilarId: it.PilarId, Resposta: resposta, ItemObservacao: nc ? "Item não conforme observado durante a inspeção na área." : "",
      Fotos: nc && programa !== "SGI" ? [`fabric://arquivos/${data.slice(0, 7)}/${randomUUID()}__evidencia.jpg`] : [],
    };
  });
  const emAberto = programa === "GRD" && rnd() < 0.03;
  const insp = {
    id, TipoDeFormulario: programa, Data: data, UnidadeAreaProcessoId: local.id,
    Unidade: u.Nome, UnidadeSigla: u.Sigla, Area: a.Nome, AreaSigla: a.Sigla, Processo: pr.Nome,
    RespAcompanhamento: "Fulano de Tal", Cargo: "Supervisor", Inspetor1: "Inspetor Demonstração", Avaliador: programa === "GRD" ? "Avaliador" : "",
    Auditor: programa === "SGI" ? "Auditor Interno" : "", Ano: Number(data.slice(0, 4)), NormaDisciplina: programa === "SGI" ? "ISO 9001" : "",
    Observacao: "Sem Observações", ScoreTotal: 70 + Math.floor(rnd() * 30), Status: "BOM", Atendimento: programa === "GRD" ? 60 + Math.floor(rnd() * 40) : null,
    AssinaturaUrl: `fabric://arquivos/${data.slice(0, 7)}/${randomUUID()}__assinatura.png`,
    EmAberto: emAberto, Inativado: rnd() < 0.01, InspetorEmail: "inspetor@sol.local", Disparado: rnd() < 0.5,
    created_date: `${data}T12:00:00.000Z`, updated_date: `${data}T12:00:00.000Z`, created_by: "inspetor@sol.local",
    Checklist,
    Metricas: programa === "GRD" ? pilares.map((p) => ({ Pilar: p.Nome, Descricao: p.Descricao, Conforme: 5, NaoConforme: 1, Atendimento: 83.33 })) : [],
  };
  inspecoes.push(insp);
  if (programa !== "SGI" && !emAberto) {
    for (const it of Checklist.filter((c) => c.Resposta === "Não")) {
      if (rnd() < 0.3) continue; // ainda não iniciado
      planos.push({
        id: randomUUID(), InspecaoId: id, ItemRef: it.Id, TipoDeFormulario: programa, Acao: "Ação corretiva definida pela área responsável.",
        Data: data, Status: rnd() < 0.5 ? "Finalizado" : "Em andamento", Responsavel: "Responsável", ResponsavelEmail: emailDoLocal.get(`${local.id}|${programa}`),
        RespExec: "Equipe", AreaResponsavel: a.Nome, Fotos: [], created_date: `${data}T13:00:00.000Z`, updated_date: `${data}T13:00:00.000Z`, created_by: "seed",
      });
    }
  }
}
for (let ano = ANO - ANOS + 1; ano <= ANO; ano++) {
  const meses = ano === ANO ? MES : 12;
  for (const l of locais) {
    for (let m = 1; m <= meses; m++) nova("SOL", dataNoMes(ano, m), l); // SOL: mensal por local
    for (const m of [3, 7, 11]) if (m <= meses) nova("GRD", dataNoMes(ano, m), l); // GRD: 3 avaliações por ano
    if (meses >= 5) nova("SGI", dataNoMes(ano, 5), l); // SGI: 1 auditoria por ano
  }
}
// resumo do PA gravado na inspeção (como inspecao.finalizar/plano.salvar gravam), se o modelo já tem essas colunas
const temColunasResumo = sql.catalogo.some((c) => c[1] === "Inspecaos" && c[2] === "QtdNaoConformes");
if (temColunasResumo && !SEM_RESUMO) {
  const porInsp = new Map();
  for (const p of planos) {
    if (!porInsp.has(p.InspecaoId)) porInsp.set(p.InspecaoId, []);
    porInsp.get(p.InspecaoId).push(p);
  }
  for (const i of inspecoes) {
    const nc = i.Checklist.filter((c) => (i.TipoDeFormulario === "SGI" ? c.Resposta.startsWith("Não Conformidade") : c.Resposta === "Não")).length;
    const ps = porInsp.get(i.id) || [];
    const temPA = i.TipoDeFormulario !== "SGI";
    const fin = ps.filter((p) => p.Status === "Finalizado").length, and = ps.length - fin, nao = temPA ? nc - ps.length : 0;
    Object.assign(i, { QtdNaoConformes: nc, PANaoIniciados: nao, PAEmAndamento: temPA ? and : 0, PAFinalizados: temPA ? fin : 0, PAPendente: temPA && nao + and > 0 });
  }
}
const t0 = Date.now();
for (let i = 0; i < inspecoes.length; i += 200) await sr.Inspecao.importar(inspecoes.slice(i, i + 200));
await sr.PlanoDeAcao.importar(planos);
const itens = inspecoes.reduce((s, i) => s + i.Checklist.length, 0);
console.log(`${temColunasResumo ? (SEM_RESUMO ? "Inspeções SEM o resumo do PA (dados antigos). " : "Inspeções com o resumo do PA. ") : ""}Volume: ${inspecoes.length} inspeções (${ANOS} ano(s)), ${itens} itens de checklist, ${planos.length} planos de ação, ${locais.length} locais (carga em ${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);

// ---------- 4) medição ----------
const cont = { consultas: 0, linhas: 0, bytes: 0, comandos: 0 };
const query = sql.query.bind(sql);
sql.query = async (texto, params) => {
  const res = await query(texto, params);
  cont.consultas++;
  cont.linhas += res.rows.length;
  cont.bytes += Buffer.byteLength(JSON.stringify(res.rows));
  return res;
};
const execute = sql.execute.bind(sql);
sql.execute = async (texto, params) => {
  cont.comandos++;
  return execute(texto, params);
};
const rctx = (email) => ({
  getClaims: () => ({ sub: `sub-${email}`, email, role: "authenticated" }),
  user: { id: `sub-${email}` },
  sql,
  getSecret: () => undefined,
});
async function chamar(email, nome, dados) {
  return JSON.parse(await executar(nome, JSON.stringify(dados ?? {}), "medir-consumo", rctx(email)));
}
// aquece o cache do catálogo (sys.columns), que é lido uma vez a cada 5 min por instância da função
await chamar("admin@sol.local", "usuarioAtual", {});

const ADMIN = "admin@sol.local", PREENCHEDOR = "preenchedor@sol.local", INSPETOR = "inspetor@sol.local";
const umaDoPreenchedor = inspecoes.find((i) => i.UnidadeAreaProcessoId === locais[0].id && i.TipoDeFormulario === "SOL" && !i.EmAberto && !i.Inativado);
const CENARIOS = [
  ["Perfil e acessos (contexto)", PREENCHEDOR, "contexto", {}],
  ["Admin › Início (indicadores)", ADMIN, "admin.indicadores", {}],
  ["Admin › Início (indicadores) de novo", ADMIN, "admin.indicadores", {}],
  ["Admin › Inspeções — ano inteiro (padrão antigo)", ADMIN, "admin.listarInspecoes", { situacao: "ativas", ano: ANO }],
  ["Admin › Inspeções — mês atual (padrão novo)", ADMIN, "admin.listarInspecoes", { situacao: "ativas", ano: ANO, mes: MES }],
  ["Admin › Planilha SOL — mês atual", ADMIN, "admin.exportarPlanilha", { programa: "SOL", ano: ANO, mes: MES }],
  ["Admin › Disparos SOL — mês atual (só confere)", ADMIN, "admin.areasSemResponsaveis", { programa: "SOL" }],
  ["Plano de Ação › lista SOL (preenchedor, 3 locais)", PREENCHEDOR, "plano.listar", { programa: "SOL" }],
  ["Plano de Ação › abrir uma inspeção", PREENCHEDOR, "plano.obter", { inspecaoId: umaDoPreenchedor.id }],
  ["Inspeção › tela de seleção", INSPETOR, "inspecao.dadosSelecao", {}],
  ["Inspeção › minhas em aberto", INSPETOR, "inspecao.minhasEmAberto", {}],
];
const resultados = [];
for (const [titulo, email, nome, dados] of CENARIOS) {
  Object.assign(cont, { consultas: 0, linhas: 0, bytes: 0, comandos: 0 });
  const ini = Date.now();
  const env = await chamar(email, nome, dados);
  const ms = Date.now() - ini;
  const registros = Array.isArray(env.data) ? env.data.length : null;
  resultados.push({ titulo, funcao: nome, ok: env.ok, status: env.status, registros, ...cont, ms });
}
// custo fixo: 10 chamadas seguidas do mesmo usuário (navegação normal)
Object.assign(cont, { consultas: 0, linhas: 0, bytes: 0, comandos: 0 });
for (let i = 0; i < 10; i++) await chamar(PREENCHEDOR, "contexto", {});
resultados.push({ titulo: "10 chamadas seguidas do mesmo usuário (custo fixo)", funcao: "contexto ×10", ok: true, registros: null, ...cont, ms: 0 });

const kb = (b) => (b / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
console.log("Tela / chamada".padEnd(56), "consultas".padStart(10), "linhas lidas".padStart(14), "KB lidos".padStart(10), "devolve".padStart(9));
for (const x of resultados) {
  const extra = x.ok ? (x.registros ?? "") : `erro ${x.status}`;
  console.log(x.titulo.padEnd(56), String(x.consultas).padStart(10), x.linhas.toLocaleString("pt-BR").padStart(14), kb(x.bytes).padStart(10), String(extra).padStart(9));
}
if (SAIDA_JSON) {
  writeFileSync(SAIDA_JSON, JSON.stringify({ quando: new Date().toISOString(), anos: ANOS, inspecoes: inspecoes.length, itens, planos: planos.length, resultados }, null, 2));
  console.log(`\nResultado gravado em ${SAIDA_JSON}`);
}
