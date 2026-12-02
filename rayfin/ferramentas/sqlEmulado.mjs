// SqlClient emulado: emula o SQL do banco do Fabric App (ctx.sql) num SQLite em memória, para exercitar
// rayfin/functions/src/sqlEntidades.ts sem fazer deploy
// (tests/fabric) e para montar a carga inicial do banco (gerar-carga-sql.mjs). As tabelas e colunas são exatamente as que o Rayfin
// gera a partir de rayfin/data (mesmo gerador do CLI: SchemaAnalyzer + ConfigGenerator do @microsoft/rayfin-core).
// Traduz só o T-SQL que o adaptador usa (OFFSET/FETCH, CONVERT(NVARCHAR(36), ...), [dbo].[Tabela], catálogo sys.*).
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function criarSqlEmulado(raiz) {
  const imp = (p) => import(pathToFileURL(path.join(raiz, p)).href);
  const core = await imp("node_modules/@microsoft/rayfin-core/dist/analysis/index.js");
  const { schema } = await imp("rayfin/.temp/compiled/data/schema.js"); // gerado por: tsc -b rayfin
  const silencioso = console.log;
  console.log = () => {}; // o analisador imprime cada campo
  let config;
  try {
    config = new core.ConfigGenerator("mssql").generateConfig(new core.SchemaAnalyzer(schema, "mssql").analyzeEntities());
  } finally {
    console.log = silencioso;
  }

  const db = new DatabaseSync(":memory:");
  // LOWER do SQL Server trata acentos (o do SQLite só ASCII)
  db.function("LOWER", { deterministic: true }, (s) => (s == null ? null : String(s).toLowerCase()));
  const catalogo = []; // linhas de sys.columns: [esquema, tabela, coluna, tipo, max_length]
  for (const ent of Object.values(config.entities)) {
    const tabela = typeof ent.source === "string" ? ent.source : ent.source.object;
    const campos = ent["x-schema"].fields;
    const cols = [];
    for (const [nome, f] of Object.entries(campos)) {
      const t = String(f.dbType).toUpperCase();
      const m = /^N?VARCHAR\((\d+|MAX)\)$/.exec(t);
      const tipo = t === "UNIQUEIDENTIFIER" ? "uniqueidentifier" : m ? "nvarchar" : t === "INT" ? "int" : t.startsWith("DECIMAL") ? "decimal" : t === "BIT" ? "bit" : t.toLowerCase();
      const max = m ? (m[1] === "MAX" ? -1 : Number(m[1]) * 2) : 16;
      catalogo.push(["dbo", tabela, nome, tipo, max]);
      const sqlite = ["int", "bit"].includes(tipo) ? "INTEGER" : tipo === "decimal" ? "REAL" : "TEXT";
      const tamanho = m && m[1] !== "MAX" ? ` CHECK (${nome} IS NULL OR length(${nome}) <= ${m[1]})` : "";
      cols.push(`[${nome}] ${sqlite}${f.nullable ? "" : " NOT NULL"}${nome === "id" ? " PRIMARY KEY" : ""}${tamanho}`);
    }
    db.exec(`CREATE TABLE [${tabela}] (${cols.join(", ")})`);
  }

  const traduzir = (sql) =>
    sql
      .replace(/\[dbo\]\./g, "")
      .replace(/CONVERT\(NVARCHAR\(36\),\s*(\[[^\]]+\])\)/g, "$1")
      .replace(/OFFSET (\d+) ROWS FETCH NEXT (\d+) ROWS ONLY/g, "LIMIT $2 OFFSET $1");
  const valores = (params = {}) => Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === "boolean" ? (v ? 1 : 0) : v === undefined ? null : v]));
  const stats = { consultas: 0, comandos: 0 };

  return {
    stats,
    db,
    catalogo,
    async query(sql, params) {
      stats.consultas++;
      if (/FROM sys\.columns/i.test(sql)) {
        const nomes = new Set(Object.values(params || {}));
        return { columns: ["esquema", "tabela", "coluna", "tipo", "tamanho"].map((name) => ({ name, type: "nvarchar" })), rows: catalogo.filter((r) => nomes.has(r[1])) };
      }
      const st = db.prepare(traduzir(sql));
      const linhas = st.all(valores(params));
      const columns = st.columns().map((c) => ({ name: c.name, type: "" }));
      return { columns, rows: linhas.map((l) => columns.map((c) => l[c.name])) };
    },
    async execute(sql, params) {
      stats.comandos++;
      const r = db.prepare(traduzir(sql)).run(valores(params));
      return { rowsAffected: Number(r.changes) };
    },
  };
}
