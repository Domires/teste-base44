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
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { gerarCargaSql } from "./carga-comum.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const semHistorico = process.argv.includes("--sem-historico");
const origem = path.resolve(args[0] || path.join(RAIZ, "server", "data", "app.db"));
const destino = path.resolve(args[1] || path.join(RAIZ, "rayfin", ".temp", "carga-inicial.sql"));
const HISTORICO = new Set(["Inspecao", "PlanoDeAcao", "LogAuditoria", "ConfiguracaoEmail"]);

const local = new DatabaseSync(origem, { readOnly: true });
const cargas = [];
for (const { name } of local.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'e_%' ORDER BY name").all()) {
  const entidade = name.slice(2);
  if (semHistorico && HISTORICO.has(entidade)) continue;
  const linhas = local
    .prepare(`SELECT id, data, created_date, updated_date, created_by FROM ${name}`)
    .all()
    .map((r) => ({ ...JSON.parse(r.data), id: r.id, created_date: r.created_date, updated_date: r.updated_date, created_by: r.created_by }));
  cargas.push([entidade, linhas]);
}
local.close();

const r = await gerarCargaSql(RAIZ, cargas, {
  destino,
  titulo: `Carga inicial do Fabric App a partir de ${path.basename(origem)}${semHistorico ? " (sem histórico)" : ""}`,
});
console.log(`[carga] ${cargas.map(([e, l]) => `${e}: ${l.length}`).join(" · ")}`);
for (const a of r.avisos) console.warn(`[carga] aviso: ${a}`);
console.log(`[carga] ${r.total} linhas em ${destino}`);
