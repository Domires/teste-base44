// Camada de entidades das funções do Fabric, com a MESMA interface usada pelas regras em server/functions
// (igual ao SDK do Base44 e ao banco local server/lib/entities.js):
//   sr.Nome.list(sort, limit) / filter(query, sort, limit) / get(id) / create(data) / bulkCreate([...])
//   update(id, data) / delete(id) / deleteMany(query)
// e, só aqui (as regras usam por server/lib/leitura.js, que tem alternativa para o banco local e o Base44):
//   filtrarCampos(query, campos, sort, limit)  -> lê só as colunas pedidas (sem tabelas filhas que não foram pedidas)
//   contar(query)                              -> SELECT COUNT(*)
//   agrupar(query, por, somar)                 -> SELECT ... COUNT(*), SUM(...) GROUP BY ...
//   atualizarColunas(id, dados)                -> UPDATE só das colunas informadas (sem reler o registro)
//
// Usa SQL direto no banco do app (ctx.sql), que roda com a identidade do app — é o equivalente ao
// "service role" do Base44. Por isso as regras SEMPRE checam o perfil (getAccess/exigir) antes de gravar.
//
// Diferenças do banco relacional em relação aos documentos JSON do Base44, tratadas aqui:
//   - Inspecao.Checklist[] e Inspecao.Metricas[] ficam nas tabelas filhas ItemInspecao e MetricaInspecao;
//   - listas (Fotos) ficam em colunas de texto com JSON;
//   - textos com mais de 4000 caracteres continuam na tabela TextoLongo;
//   - User (nome usado nas regras) é a tabela de Usuario.
// O resultado de toda consulta é conferido em memória com as mesmas regras do banco local (server/lib/consulta.js),
// então um filtro devolve exatamente os mesmos registros nos dois ambientes; o SQL só reduz o que é lido.
import { randomUUID } from "node:crypto";
import type { SqlClient } from "@microsoft/fabric-user-data-functions";
import { matches, parseArgs, sortRecords } from "../../../server/lib/consulta.js";
import { HttpError } from "../../../server/lib/http.js";
import { agruparEmMemoria } from "../../../server/lib/leitura.js";

type Registro = Record<string, any>;
type Consulta = Record<string, any>;

interface ConfigFilho {
  entidade: string; // entidade da tabela filha
  chave: string; // coluna que aponta para o registro pai
  renomear?: Record<string, string>; // campo no objeto -> coluna (ex.: Id -> ItemId)
}
interface ConfigEntidade {
  tabela: string; // nome da tabela gerada pelo Rayfin (plural do nome da classe)
  json?: string[]; // campos lista/objeto guardados como JSON em texto
  longos?: string[]; // campos que podem passar de 4000 caracteres (continuação em TextoLongo)
  filhos?: Record<string, ConfigFilho>; // campo lista -> tabela filha
}

// Nomes das tabelas: o Rayfin usa o plural do nome da classe (EntityNameResolver.getPlural do @microsoft/rayfin-lib).
export const ENTIDADES: Record<string, ConfigEntidade> = {
  Unidade: { tabela: "Unidades" },
  Area: { tabela: "Areas" },
  Processo: { tabela: "Processos" },
  UnidadeAreaProcesso: { tabela: "UnidadeAreaProcessos" },
  TipoDeInspecao: { tabela: "TipoDeInspecaos" },
  Agendamento: { tabela: "Agendamentos" },
  Pilar: { tabela: "Pilars" },
  ItemSol: { tabela: "ItemSols" },
  ItemGrd: { tabela: "ItemGrds" },
  ItemSgi: { tabela: "ItemSgis" },
  Inspetor: { tabela: "Inspetors" },
  Auditor: { tabela: "Auditors" },
  Responsavel: { tabela: "Responsavels" },
  ResponsavelSgi: { tabela: "ResponsavelSgis" },
  Facilitador: { tabela: "Facilitadors" },
  Gestor: { tabela: "Gestors" },
  Lider: { tabela: "Liders" },
  Vinculo: { tabela: "Vinculos" },
  Inspecao: {
    tabela: "Inspecaos",
    filhos: {
      Checklist: { entidade: "ItemInspecao", chave: "InspecaoId", renomear: { Id: "ItemId" } },
      Metricas: { entidade: "MetricaInspecao", chave: "InspecaoId" },
    },
  },
  ItemInspecao: { tabela: "ItemInspecaos", json: ["Fotos"] },
  MetricaInspecao: { tabela: "MetricaInspecaos" },
  PlanoDeAcao: { tabela: "PlanoDeAcaos", json: ["Fotos"], longos: ["Acao"] },
  LogAuditoria: { tabela: "LogAuditorias" },
  ConfiguracaoEmail: { tabela: "ConfiguracaoEmails", longos: ["CorpoIndividual", "CorpoLote"] },
  User: { tabela: "Usuarios" },
  Usuario: { tabela: "Usuarios" },
  TextoLongo: { tabela: "TextoLongos" },
};

const META = new Set(["id", "created_date", "updated_date", "created_by"]);
const TAM_PAGINA = 500; // linhas por consulta (o serviço limita linhas e tamanho de cada resultado)
const MAX_PARAMS = 1800; // o SQL Server aceita até 2100 parâmetros por comando
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------- estrutura das tabelas (lida do catálogo do banco; muda só a cada deploy) ----------
interface Coluna { nome: string; tipo: string; max: number | null }
interface Tabela { sql: string; colunas: Map<string, Coluna> }
let catalogo: { lido: number; tabelas: Map<string, Tabela> } | null = null;

async function lerCatalogo(sql: SqlClient): Promise<Map<string, Tabela>> {
  if (catalogo && Date.now() - catalogo.lido < 5 * 60_000) return catalogo.tabelas;
  const nomes = [...new Set(Object.values(ENTIDADES).map((e) => e.tabela))];
  const params: Record<string, unknown> = {};
  nomes.forEach((n, i) => (params[`t${i}`] = n));
  const r = await sql.query(
    `SELECT s.name AS esquema, t.name AS tabela, c.name AS coluna, ty.name AS tipo, c.max_length AS tamanho
       FROM sys.columns c
       JOIN sys.tables t ON t.object_id = c.object_id
       JOIN sys.schemas s ON s.schema_id = t.schema_id
       JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      WHERE t.name IN (${nomes.map((_, i) => `@t${i}`).join(", ")})`,
    params,
  );
  // agrupa por tabela e esquema; havendo a mesma tabela em mais de um esquema, fica a do dbo
  const porTabela = new Map<string, Map<string, Map<string, Coluna>>>();
  for (const [esquema, tabela, coluna, tipo, tamanho] of r.rows as [string, string, string, string, number][]) {
    if (!porTabela.has(tabela)) porTabela.set(tabela, new Map());
    const esquemas = porTabela.get(tabela)!;
    if (!esquemas.has(esquema)) esquemas.set(esquema, new Map());
    const t = String(tipo).toLowerCase();
    const bytes = Number(tamanho);
    const max = bytes > 0 && /^n(var)?char$/.test(t) ? bytes / 2 : bytes > 0 && /char$/.test(t) ? bytes : null;
    esquemas.get(esquema)!.set(String(coluna).toLowerCase(), { nome: String(coluna), tipo: t, max });
  }
  const tabelas = new Map<string, Tabela>();
  for (const [tabela, esquemas] of porTabela) {
    const esquema = esquemas.has("dbo") ? "dbo" : [...esquemas.keys()][0];
    tabelas.set(tabela, { sql: `[${esquema}].[${tabela}]`, colunas: esquemas.get(esquema)! });
  }
  for (const n of nomes) {
    if (!tabelas.has(n)) throw new HttpError(500, `Tabela ${n} não encontrada no banco do app. Rode "npx rayfin up" para aplicar o esquema (rayfin/data).`);
  }
  catalogo = { lido: Date.now(), tabelas };
  return tabelas;
}

const ehTexto = (c: Coluna) => /char|text/.test(c.tipo);
const ehUuid = (c: Coluna) => c.tipo === "uniqueidentifier";
const ehBit = (c: Coluna) => c.tipo === "bit";
const ehNumero = (c: Coluna) => /int|decimal|numeric|float|real|money/.test(c.tipo);
const q = (nome: string) => `[${nome.replace(/]/g, "]]")}]`;

// ---------- conversão de valores ----------
function doBanco(c: Coluna, v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (ehUuid(c)) return String(v).toLowerCase();
  if (ehBit(c)) return v === true || v === 1 || v === "1" || v === "true";
  if (ehNumero(c)) return typeof v === "number" ? v : Number(v);
  return v;
}

function paraBanco(c: Coluna, v: unknown, entidade: string): unknown {
  if (v === null || v === undefined) return null;
  if (ehBit(c)) return v === true || v === 1 || v === "1" || v === "true" ? 1 : 0;
  if (ehNumero(c)) {
    if (v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  let s = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (c.max && s.length > c.max) {
    console.warn(`[dados] ${entidade}.${c.nome}: texto com ${s.length} caracteres cortado para ${c.max}.`);
    s = s.slice(0, c.max);
  }
  return s;
}

// ---------- tradução dos filtros para SQL (só reduz a leitura: o resultado é conferido com matches()) ----------
class Parametros {
  valores: Record<string, unknown> = {};
  // true quando alguma condição do filtro ficou só para a conferência em memória (o SQL lê um conjunto maior):
  // nesse caso não dá para contar, agrupar ou limitar no próprio SQL
  incompleto = false;
  private n = 0;
  add(v: unknown): string {
    const nome = `p${this.n++}`;
    this.valores[nome] = v;
    return `@${nome}`;
  }
  get total() { return this.n; }
}

const normTexto = (v: string) => v.trim().toLowerCase();

function exprColuna(c: Coluna): string {
  if (ehUuid(c)) return `LOWER(CONVERT(NVARCHAR(36), ${q(c.nome)}))`;
  if (ehTexto(c)) return `LOWER(LTRIM(RTRIM(${q(c.nome)})))`;
  return q(c.nome);
}

// condição de igualdade com a mesma regra do eq() local; null = sem filtro possível
function igual(c: Coluna, v: unknown, p: Parametros): string | null {
  if (v === null || v === undefined) return ehTexto(c) ? `(${q(c.nome)} IS NULL OR ${q(c.nome)} = '')` : `${q(c.nome)} IS NULL`;
  if (typeof v === "string") {
    if (!(ehTexto(c) || ehUuid(c))) return null;
    if (ehUuid(c) && !UUID.test(v.trim())) return "1 = 0";
    return `${exprColuna(c)} = ${p.add(normTexto(v))}`;
  }
  if (typeof v === "boolean") return ehBit(c) ? `${q(c.nome)} = ${p.add(v ? 1 : 0)}` : null;
  if (typeof v === "number") return ehNumero(c) ? `${q(c.nome)} = ${p.add(v)}` : null;
  return null;
}

function condicaoCampo(c: Coluna, cond: unknown, p: Parametros): string | null {
  if (!cond || typeof cond !== "object" || Array.isArray(cond)) {
    const s = igual(c, cond, p);
    if (!s) p.incompleto = true;
    return s;
  }
  const partes: string[] = [];
  for (const [op, arg] of Object.entries(cond as Record<string, unknown>)) {
    let s: string | null = null;
    switch (op) {
      case "$in":
      case "$nin": {
        const lista = Array.isArray(arg) ? arg : [];
        if (!lista.length) { s = op === "$in" ? "1 = 0" : null; break; }
        if (!lista.every((x) => typeof x === "string") || !(ehTexto(c) || ehUuid(c))) break;
        const vals = (lista as string[]).map(normTexto).filter((x) => !ehUuid(c) || UUID.test(x));
        if (!vals.length) { s = op === "$in" ? "1 = 0" : null; break; }
        const inList = `${exprColuna(c)} IN (${vals.map((x) => p.add(x)).join(", ")})`;
        s = op === "$in" ? inList : `(${q(c.nome)} IS NULL OR NOT ${inList})`;
        break;
      }
      case "$ne": {
        if (arg === null || arg === undefined) break;
        const e = igual(c, arg, p);
        s = e && e !== "1 = 0" ? `(${q(c.nome)} IS NULL OR NOT (${e}))` : null;
        break;
      }
      case "$gt": case "$gte": case "$lt": case "$lte": {
        const sinal = { $gt: ">", $gte: ">=", $lt: "<", $lte: "<=" }[op];
        if ((typeof arg === "string" && ehTexto(c)) || (typeof arg === "number" && ehNumero(c))) s = `(${q(c.nome)} IS NOT NULL AND ${q(c.nome)} ${sinal} ${p.add(arg)})`;
        break;
      }
      case "$exists": {
        const vazio = ehTexto(c) ? `(${q(c.nome)} IS NULL OR ${q(c.nome)} = '')` : `${q(c.nome)} IS NULL`;
        s = arg ? `NOT ${vazio}` : vazio;
        break;
      }
      default:
        break; // $regex, $options...: só em memória
    }
    if (s) partes.push(s);
    else if (!(op === "$nin" && Array.isArray(arg) && !arg.length) && op !== "$options") p.incompleto = true;
  }
  return partes.length ? partes.join(" AND ") : null;
}

function traduzir(t: Tabela, query: Consulta | undefined, p: Parametros): string | null {
  const partes: string[] = [];
  for (const [k, cond] of Object.entries(query || {})) {
    if (k === "$or" || k === "$and") {
      const sub = (Array.isArray(cond) ? cond : []).map((qq) => traduzir(t, qq, p));
      if (k === "$or") {
        if (sub.length && sub.every((x) => x)) partes.push(`(${sub.map((x) => `(${x})`).join(" OR ")})`);
        else p.incompleto = true;
      } else {
        for (const x of sub) if (x) partes.push(`(${x})`);
      }
      continue;
    }
    const c = t.colunas.get(k.toLowerCase());
    if (!c) {
      p.incompleto = true;
      continue; // campo fora da tabela (ex.: Checklist): só em memória
    }
    const s = condicaoCampo(c, cond, p);
    if (s) partes.push(s);
  }
  return partes.length ? partes.join(" AND ") : null;
}

// ---------- cliente ----------
export interface Entidades {
  [nome: string]: ReturnType<typeof criarCliente>;
}

// aoGravar: avisado a cada gravação (nome da entidade), ex.: para limpar o cache de perfis (contexto.ts)
export function criarEntidades(sql: SqlClient, emailUsuario: string | null, aoGravar?: (entidade: string) => void): Entidades {
  const clientes = new Map<string, ReturnType<typeof criarCliente>>();
  return new Proxy({} as Entidades, {
    get(_, nome) {
      if (typeof nome !== "string" || nome === "then") return undefined;
      if (!clientes.has(nome)) clientes.set(nome, criarCliente(sql, nome, emailUsuario, aoGravar));
      return clientes.get(nome);
    },
  });
}

function criarCliente(sql: SqlClient, nome: string, emailUsuario: string | null, aoGravar?: (entidade: string) => void) {
  const cfg = ENTIDADES[nome];
  if (!cfg) throw new HttpError(404, `Entidade desconhecida: ${nome}`);
  const tabela = async () => (await lerCatalogo(sql)).get(cfg.tabela)!;
  const gravou = () => {
    try {
      aoGravar?.(nome);
    } catch {
      /* só um aviso */
    }
  };

  // colunas: lista de colunas do SELECT (padrão: todas)
  async function selecionar(where: string | null, params: Record<string, unknown>, ordem = "[id]", limite?: number, pular = 0, colunas?: string[]): Promise<Registro[]> {
    const t = await tabela();
    const linhas: Registro[] = [];
    let offset = pular;
    const lista = colunas?.length ? colunas.map(q).join(", ") : "*";
    for (;;) {
      const pagina = limite ? Math.min(TAM_PAGINA, limite - linhas.length) : TAM_PAGINA;
      if (pagina <= 0) break;
      const r = await sql.query(
        `SELECT ${lista} FROM ${t.sql}${where ? ` WHERE ${where}` : ""} ORDER BY ${ordem} OFFSET ${offset} ROWS FETCH NEXT ${pagina} ROWS ONLY`,
        params,
      );
      for (const row of r.rows) {
        const reg: Registro = {};
        r.columns.forEach((col, i) => {
          const c = t.colunas.get(col.name.toLowerCase()) || { nome: col.name, tipo: String(col.type || "").toLowerCase(), max: null };
          const v = doBanco(c, row[i]);
          if (v !== undefined) reg[c.nome] = v;
        });
        for (const f of cfg.json || []) reg[f] = lerJson(reg[f]);
        linhas.push(reg);
      }
      if (r.rows.length < pagina) break;
      offset += pagina;
    }
    return linhas;
  }

  // completa os registros com as tabelas filhas e os textos longos
  // campos: só completa o que foi pedido (filtrarCampos); sem campos, completa tudo
  async function completar(regs: Registro[], campos?: Set<string>): Promise<Registro[]> {
    if (!regs.length) return regs;
    for (const [campo, f] of Object.entries(cfg.filhos || {})) {
      if (campos && !campos.has(campo)) continue;
      const filho = criarCliente(sql, f.entidade, emailUsuario);
      const porPai = new Map<string, Registro[]>();
      for (const ids of lotes(regs.map((r) => r.id), 200)) {
        const p = new Parametros();
        const linhas = await filho.selecionarBruto(`LOWER(${q(f.chave)}) IN (${ids.map((id) => p.add(String(id).toLowerCase())).join(", ")})`, p.valores, `${q(f.chave)}, [Posicao]`);
        for (const l of linhas) {
          const k = String(l[f.chave]).toLowerCase();
          if (!porPai.has(k)) porPai.set(k, []);
          porPai.get(k)!.push(l);
        }
      }
      const volta = Object.fromEntries(Object.entries(f.renomear || {}).map(([a, b]) => [b, a]));
      for (const r of regs) {
        r[campo] = (porPai.get(String(r.id).toLowerCase()) || []).map((l) => {
          const item: Registro = {};
          for (const [k, v] of Object.entries(l)) {
            if (META.has(k) || k === f.chave || k === "Posicao") continue;
            item[volta[k] || k] = v;
          }
          return item;
        });
      }
    }
    const longos = (cfg.longos || []).filter((f) => !campos || campos.has(f));
    if (longos.length) {
      const t = await tabela();
      const cheios = regs.filter((r) => longos.some((f) => {
        const c = t.colunas.get(f.toLowerCase());
        return c?.max && typeof r[f] === "string" && r[f].length >= c.max;
      }));
      if (cheios.length) {
        const textos = criarCliente(sql, "TextoLongo", emailUsuario);
        for (const ids of lotes(cheios.map((r) => r.id), 200)) {
          const p = new Parametros();
          const partes = await textos.selecionarBruto(
            `[Entidade] = ${p.add(cfg.tabela)} AND LOWER([RegistroId]) IN (${ids.map((id) => p.add(String(id).toLowerCase())).join(", ")})`,
            p.valores, "[RegistroId], [Campo], [Parte]",
          );
          for (const parte of partes) {
            const r = cheios.find((x) => String(x.id).toLowerCase() === String(parte.RegistroId).toLowerCase());
            if (r && longos.includes(parte.Campo)) r[parte.Campo] = String(r[parte.Campo] || "") + String(parte.Texto || "");
          }
        }
      }
    }
    return regs;
  }

  // campos: lê só essas colunas (+ id e as usadas no filtro/ordem) e só as tabelas filhas/textos longos pedidos
  async function ler(query: Consulta | undefined, sortOrOpts?: any, lim?: any, campos?: string[]): Promise<Registro[]> {
    const { sort, limit, skip } = parseArgs(sortOrOpts, lim);
    const t = await tabela();
    const p = new Parametros();
    const where = traduzir(t, query, p);
    let colunas: string[] | undefined;
    if (campos) {
      const nomes = new Set(["id", ...campos, ...camposDaConsulta(query), String(sort || "-created_date").replace(/^-/, "")]);
      colunas = [...nomes].map((n) => t.colunas.get(n.toLowerCase())?.nome).filter((n): n is string => !!n);
    }
    // list(sort, limit) sem filtro: ordena e limita no próprio SQL (ex.: últimos 1000 registros do log)
    const campoOrdem = String(sort || "-created_date").trim();
    const colOrdem = /^-?\w+$/.test(campoOrdem) ? t.colunas.get(campoOrdem.replace(/^-/, "").toLowerCase()) : undefined;
    const semFiltro = !query || !Object.keys(query).length;
    // Com limite, ordena e limita no próprio SQL quando dá o mesmo resultado da ordenação em memória:
    // sem filtro, ou com o filtro inteiro traduzido para SQL e ordenação por número/data ISO (ex.: "-updated_date").
    const ordemIgual = colOrdem && (!ehTexto(colOrdem) || /date|^data/i.test(colOrdem.nome));
    const podeLimitar = limit && colOrdem && (semFiltro || (!p.incompleto && ordemIgual));
    const ordemSql = podeLimitar ? `${q(colOrdem!.nome)} ${campoOrdem.startsWith("-") ? "DESC" : "ASC"}, [id]` : undefined;
    let regs = (await selecionar(where, p.valores, ordemSql, ordemSql ? Number(limit) + Number(skip || 0) : undefined, 0, colunas)).filter((r) => matches(r, query || {}));
    regs = sortRecords(regs, sort || "-created_date");
    if (skip) regs = regs.slice(Number(skip));
    if (limit) regs = regs.slice(0, Number(limit));
    if (!campos) return completar(regs);
    // só os campos pedidos (+ id), como no banco local (server/lib/leitura.js)
    const pedidos = new Set(campos);
    const saida = (await completar(regs, pedidos)).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k === "id" || pedidos.has(k))));
    return saida;
  }

  async function obter(id: string): Promise<Registro | null> {
    if (!UUID.test(String(id || "").trim())) return null;
    const p = new Parametros();
    const [r] = await selecionar(`[id] = ${p.add(String(id).trim())}`, p.valores);
    return r ? (await completar([r]))[0] : null;
  }

  // grava as colunas da própria tabela; devolve os campos que vão para tabelas filhas / TextoLongo
  async function colunasParaGravar(dados: Registro) {
    const t = await tabela();
    const colunas: [Coluna, unknown][] = [];
    const longos: Record<string, string> = {};
    for (const [k, v] of Object.entries(dados)) {
      if (k === "id" || cfg.filhos?.[k]) continue;
      const c = t.colunas.get(k.toLowerCase());
      if (!c) {
        console.warn(`[dados] ${nome}: campo "${k}" não existe na tabela ${cfg.tabela} e foi ignorado.`);
        continue;
      }
      if (cfg.longos?.includes(c.nome) && typeof v === "string" && c.max && v.length > c.max) {
        longos[c.nome] = v.slice(c.max);
        colunas.push([c, v.slice(0, c.max)]);
        continue;
      }
      if (cfg.longos?.includes(c.nome)) longos[c.nome] = "";
      colunas.push([c, paraBanco(c, v, nome)]);
    }
    return { colunas, longos };
  }

  async function gravarLongos(id: string, longos: Record<string, string>) {
    const campos = Object.keys(longos);
    if (!campos.length) return;
    const textos = await (await lerCatalogo(sql)).get(ENTIDADES.TextoLongo.tabela)!;
    const p = new Parametros();
    await sql.execute(
      `DELETE FROM ${textos.sql} WHERE [Entidade] = ${p.add(cfg.tabela)} AND LOWER([RegistroId]) = ${p.add(id.toLowerCase())} AND [Campo] IN (${campos.map((c) => p.add(c)).join(", ")})`,
      p.valores,
    );
    const linhas: Registro[] = [];
    for (const campo of campos) {
      const resto = longos[campo];
      for (let i = 0, parte = 1; i < resto.length; i += 4000, parte++) {
        linhas.push({ Entidade: cfg.tabela, RegistroId: id, Campo: campo, Parte: parte, Texto: resto.slice(i, i + 4000) });
      }
    }
    if (linhas.length) await criarCliente(sql, "TextoLongo", emailUsuario).inserirVarios(linhas);
  }

  async function gravarFilhos(id: string, dados: Registro) {
    for (const [campo, f] of Object.entries(cfg.filhos || {})) {
      if (!(campo in dados)) continue;
      const filho = criarCliente(sql, f.entidade, emailUsuario);
      const tf = await filho.tabelaSql();
      const p = new Parametros();
      await sql.execute(`DELETE FROM ${tf} WHERE LOWER(${q(f.chave)}) = ${p.add(id.toLowerCase())}`, p.valores);
      const itens: Registro[] = (Array.isArray(dados[campo]) ? dados[campo] : []).map((item: Registro, i: number) => {
        const linha: Registro = { [f.chave]: id, Posicao: i + 1 };
        for (const [k, v] of Object.entries(item || {})) linha[f.renomear?.[k] || k] = v;
        return linha;
      });
      if (itens.length) await filho.inserirVarios(itens);
    }
  }

  // INSERT de vários registros por comando (respeitando o limite de parâmetros); sem tabelas filhas.
  // preservarMeta: mantém id/created_date/updated_date/created_by do registro (carga de dados existentes).
  async function inserirVarios(lista: Registro[], preservarMeta = false): Promise<string[]> {
    const t = await tabela();
    const agora = new Date().toISOString();
    const preparados = [];
    for (const dados of lista) {
      const id = UUID.test(String(dados.id || "")) ? String(dados.id).toLowerCase() : randomUUID();
      const meta = { created_date: agora, updated_date: agora, created_by: emailUsuario };
      const { colunas } = await colunasParaGravar(preservarMeta ? { ...meta, ...dados } : { ...dados, ...meta });
      preparados.push({ id, colunas });
    }
    const todas = [...new Set(preparados.flatMap((x) => x.colunas.map(([c]) => c.nome)))];
    const porLinha = todas.length + 1;
    const porComando = Math.max(1, Math.floor(MAX_PARAMS / porLinha));
    for (const lote of lotes(preparados, porComando)) {
      const p = new Parametros();
      const valores = lote.map((x) => {
        const m = new Map(x.colunas.map(([c, v]) => [c.nome, v]));
        return `(${[p.add(x.id), ...todas.map((n) => p.add(m.has(n) ? m.get(n) : null))].join(", ")})`;
      });
      await sql.execute(`INSERT INTO ${t.sql} ([id], ${todas.map(q).join(", ")}) VALUES ${valores.join(", ")}`, p.valores);
    }
    return preparados.map((x) => x.id);
  }

  const cliente = {
    async list(sort?: any, limit?: any) {
      return ler({}, sort, limit);
    },
    async filter(query?: Consulta, sort?: any, limit?: any) {
      return ler(query, sort, limit);
    },
    async get(id: string) {
      const r = await obter(id);
      if (!r) throw new HttpError(404, `${nome} não encontrado(a).`);
      return r;
    },
    async create(dados: Registro) {
      gravou();
      const [id] = await inserirVarios([dados]);
      await gravarFilhos(id, dados);
      const { longos } = await colunasParaGravar(dados);
      if (Object.values(longos).some(Boolean)) await gravarLongos(id, longos);
      return cliente.get(id);
    },
    async bulkCreate(lista: Registro[]) {
      const out = [];
      for (const d of lista) out.push(await cliente.create(d));
      return out;
    },
    async update(id: string, dados: Registro) {
      gravou();
      const atual = await obter(id);
      if (!atual) throw new HttpError(404, `${nome} não encontrado(a).`);
      const t = await tabela();
      const { colunas, longos } = await colunasParaGravar({ ...dados, updated_date: new Date().toISOString() });
      const sets = colunas.filter(([c]) => !["created_date", "created_by"].includes(c.nome));
      const p = new Parametros();
      await sql.execute(`UPDATE ${t.sql} SET ${sets.map(([c, v]) => `${q(c.nome)} = ${p.add(v)}`).join(", ")} WHERE [id] = ${p.add(atual.id)}`, p.valores);
      await gravarFilhos(atual.id, dados);
      await gravarLongos(atual.id, longos);
      return cliente.get(atual.id);
    },
    async delete(id: string) {
      gravou();
      const atual = await obter(id);
      if (!atual) return { success: true };
      const cat = await lerCatalogo(sql);
      for (const f of Object.values(cfg.filhos || {})) {
        const p = new Parametros();
        await sql.execute(`DELETE FROM ${cat.get(ENTIDADES[f.entidade].tabela)!.sql} WHERE LOWER(${q(f.chave)}) = ${p.add(atual.id)}`, p.valores);
      }
      if (cfg.longos?.length) {
        const p = new Parametros();
        await sql.execute(`DELETE FROM ${cat.get(ENTIDADES.TextoLongo.tabela)!.sql} WHERE [Entidade] = ${p.add(cfg.tabela)} AND LOWER([RegistroId]) = ${p.add(atual.id)}`, p.valores);
      }
      const p = new Parametros();
      await sql.execute(`DELETE FROM ${cat.get(cfg.tabela)!.sql} WHERE [id] = ${p.add(atual.id)}`, p.valores);
      return { success: true };
    },
    async deleteMany(query: Consulta) {
      const regs = await ler(query);
      for (const r of regs) await cliente.delete(r.id);
      return { deleted: regs.length };
    },
    // Carga de dados existentes (ferramentas/gerar-carga-sql.mjs): grava mantendo id e datas, com tabelas filhas e textos longos.
    async importar(lista: Registro[]) {
      gravou();
      await inserirVarios(lista, true);
      for (const dados of lista) {
        if (cfg.filhos) await gravarFilhos(String(dados.id).toLowerCase(), dados);
        if (cfg.longos) {
          const { longos } = await colunasParaGravar(dados);
          if (Object.values(longos).some(Boolean)) await gravarLongos(String(dados.id).toLowerCase(), longos);
        }
      }
      return lista.length;
    },
    // ---- leituras econômicas (server/lib/leitura.js) ----
    async filtrarCampos(query: Consulta | undefined, campos: string[], sort?: any, limit?: any) {
      return ler(query, sort, limit, campos);
    },
    async contar(query?: Consulta) {
      const t = await tabela();
      const p = new Parametros();
      const where = traduzir(t, query, p);
      if (p.incompleto) return (await ler(query, undefined, undefined, ["id"])).length;
      const r = await sql.query(`SELECT COUNT(*) AS total FROM ${t.sql}${where ? ` WHERE ${where}` : ""}`, p.valores);
      return Number(r.rows[0]?.[0] ?? 0);
    },
    // [{ ...campos de "por", total, ...somas }]; filtro que não vira SQL inteiro: agrupa em memória (mesmo resultado)
    async agrupar(query: Consulta | undefined, por: string[], somar: string[] = []) {
      const t = await tabela();
      const p = new Parametros();
      const where = traduzir(t, query, p);
      const cPor = por.map((n) => t.colunas.get(n.toLowerCase()));
      const cSoma = somar.map((n) => t.colunas.get(n.toLowerCase()));
      if (p.incompleto || cPor.some((c) => !c) || cSoma.some((c) => !c || !ehNumero(c))) {
        return agruparEmMemoria(await ler(query, undefined, undefined, [...por, ...somar]), por, somar);
      }
      const r = await sql.query(
        `SELECT ${[...cPor.map((c) => q(c!.nome)), "COUNT(*) AS [__total]", ...cSoma.map((c, i) => `SUM(${q(c!.nome)}) AS [__s${i}]`)].join(", ")}
           FROM ${t.sql}${where ? ` WHERE ${where}` : ""}${cPor.length ? ` GROUP BY ${cPor.map((c) => q(c!.nome)).join(", ")}` : ""}`,
        p.valores,
      );
      return r.rows.map((row) => {
        const g: Registro = {};
        cPor.forEach((c, i) => (g[por[i]] = doBanco(c!, row[i]) ?? null));
        g.total = Number(row[cPor.length] ?? 0);
        cSoma.forEach((_, i) => (g[somar[i]] = Number(row[cPor.length + 1 + i] ?? 0)));
        return g;
      });
    },
    // UPDATE só das colunas informadas, sem reler o registro e sem mexer em updated_date (ex.: resumo da inspeção)
    async atualizarColunas(id: string, dados: Registro) {
      if (!UUID.test(String(id || "").trim())) throw new HttpError(404, `${nome} não encontrado(a).`);
      const t = await tabela();
      const { colunas } = await colunasParaGravar(dados);
      if (!colunas.length) return { atualizados: 0 };
      const p = new Parametros();
      const r = await sql.execute(`UPDATE ${t.sql} SET ${colunas.map(([c, v]) => `${q(c.nome)} = ${p.add(v)}`).join(", ")} WHERE [id] = ${p.add(String(id).trim())}`, p.valores);
      gravou();
      return { atualizados: r.rowsAffected };
    },
    // uso interno do adaptador
    selecionarBruto: (where: string, params: Record<string, unknown>, ordem: string) => selecionar(where, params, ordem),
    inserirVarios,
    tabelaSql: async () => (await tabela()).sql,
  };
  return cliente;
}

// campos citados num filtro (inclusive dentro de $or/$and), para o SELECT de filtrarCampos trazer o que matches() confere
function camposDaConsulta(query: Consulta | undefined): string[] {
  const out: string[] = [];
  for (const [k, cond] of Object.entries(query || {})) {
    if (k === "$or" || k === "$and") for (const qq of Array.isArray(cond) ? cond : []) out.push(...camposDaConsulta(qq));
    else out.push(k);
  }
  return out;
}

function lerJson(v: unknown): unknown {
  if (typeof v !== "string") return v ?? [];
  if (!v.trim()) return [];
  try {
    return JSON.parse(v);
  } catch {
    return [];
  }
}

function lotes<T>(lista: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n));
  return out;
}
