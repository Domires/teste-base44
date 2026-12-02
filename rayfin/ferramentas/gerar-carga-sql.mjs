// Gera um script T-SQL com a CARGA INICIAL do banco do Fabric App a partir do banco local (SQLite do server/).
// Use para levar ao Fabric os cadastros (unidades, áreas, processos, checklists SOL/GRD/SGI, pilares, pessoas,
// vínculos, tipos de inspeção, usuários) e, se quiser, o histórico de inspeções e planos de ação.
//
// O banco do Fabric App começa vazio, e os cadastros se referenciam por id (ex.: ItemGrd.PilarId), por isso a
// importação por Excel do Admin não basta para a primeira carga. Este script mantém ids e datas.
// Os registros passam pelo MESMO adaptador das funções (rayfin/functions/src/sqlEntidades.ts) sobre um SQL emulado
// com as tabelas geradas de rayfin/data — então a separação em tabelas filhas (Checklist -> ItemInspecao etc.),
// os textos longos e os limites de tamanho das colunas são os mesmos do app no Fabric.
//
// Uso (na raiz do projeto, depois de "npm run seed" ou com o banco de produção local):
//   node node_modules/typescript/bin/tsc -b rayfin
//   node rayfin/ferramentas/gerar-carga-sql.mjs [banco.db] [saida.sql] [--sem-historico]
//     banco.db  padrão: server/data/app.db
//     saida.sql padrão: rayfin/.temp/carga-inicial.sql
//     --sem-historico: só cadastros (sem Inspecao, PlanoDeAcao, LogAuditoria, ConfiguracaoEmail)
// Depois rode o .sql no banco do app (editor de consultas do banco SQL do item no Fabric, SSMS ou Azure Data Studio),
// com o banco VAZIO (logo depois do primeiro "rayfin up").
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";
import { criarSqlEmulado } from "./sqlEmulado.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const semHistorico = process.argv.includes("--sem-historico");
const origem = path.resolve(args[0] || path.join(RAIZ, "server", "data", "app.db"));
const destino = path.resolve(args[1] || path.join(RAIZ, "rayfin", ".temp", "carga-inicial.sql"));
const HISTORICO = new Set(["Inspecao", "PlanoDeAcao", "LogAuditoria", "ConfiguracaoEmail"]);

const temp = path.join(RAIZ, "rayfin", ".temp");
mkdirSync(temp, { recursive: true });
const bundle = path.join(temp, "sqlEntidades.carga.mjs");
await build({
  entryPoints: [path.join(RAIZ, "rayfin", "functions", "src", "sqlEntidades.ts")],
  bundle: true, format: "esm", platform: "node", target: "node20", outfile: bundle, logLevel: "error",
});
const { criarEntidades, ENTIDADES } = await import(pathToFileURL(bundle).href);

const sql = await criarSqlEmulado(RAIZ);
const sr = criarEntidades(sql, "carga-inicial");
const local = new DatabaseSync(origem, { readOnly: true });
const resumo = [];
for (const { name } of local.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'e_%' ORDER BY name").all()) {
  const entidade = name.slice(2);
  if (!ENTIDADES[entidade]) { console.warn(`[carga] tabela local ${name} ignorada (sem entidade no Fabric)`); continue; }
  if (semHistorico && HISTORICO.has(entidade)) continue;
  const linhas = local
    .prepare(`SELECT id, data, created_date, updated_date, created_by FROM ${name}`)
    .all()
    .map((r) => ({ ...JSON.parse(r.data), id: r.id, created_date: r.created_date, updated_date: r.updated_date, created_by: r.created_by }));
  if (linhas.length) await sr[entidade].importar(linhas);
  resumo.push(`${entidade}: ${linhas.length}`);
}
local.close();

// exporta o banco emulado como INSERTs T-SQL (as colunas e tipos são os do catálogo gerado de rayfin/data)
const tipos = new Map(sql.catalogo.map(([, t, c, tipo]) => [`${t}.${c}`, tipo]));
const literal = (tabela, col, v) => {
  if (v === null || v === undefined) return "NULL";
  const tipo = tipos.get(`${tabela}.${col}`);
  if (tipo === "bit") return v ? "1" : "0";
  if (["int", "decimal"].includes(tipo)) return String(Number(v));
  return `N'${String(v).replace(/'/g, "''")}'`;
};
const saida = [
  "-- Carga inicial do Fabric App (Programa SOL, GRD & SGI) — gerado por rayfin/ferramentas/gerar-carga-sql.mjs",
  `-- Origem: ${path.basename(origem)} em ${new Date().toISOString()}${semHistorico ? " (sem histórico)" : ""}`,
  "-- Rode com o banco do app VAZIO. Tudo numa transação: se algo falhar, nada é gravado.",
  "SET XACT_ABORT ON;",
  "BEGIN TRANSACTION;",
];
let total = 0;
for (const { name: tabela } of sql.db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()) {
  const linhas = sql.db.prepare(`SELECT * FROM [${tabela}]`).all();
  if (!linhas.length) continue;
  const cols = Object.keys(linhas[0]);
  saida.push("", `-- ${tabela}: ${linhas.length} registro(s)`);
  for (let i = 0; i < linhas.length; i += 200) {
    const lote = linhas.slice(i, i + 200);
    saida.push(`INSERT INTO [dbo].[${tabela}] (${cols.map((c) => `[${c}]`).join(", ")}) VALUES`);
    saida.push(lote.map((l) => `  (${cols.map((c) => literal(tabela, c, l[c])).join(", ")})`).join(",\n") + ";");
  }
  total += linhas.length;
}
saida.push("", "COMMIT TRANSACTION;", "");
mkdirSync(path.dirname(destino), { recursive: true });
writeFileSync(destino, saida.join("\n"));
console.log(`[carga] ${resumo.join(" · ")}`);
console.log(`[carga] ${total} linhas em ${destino}`);
