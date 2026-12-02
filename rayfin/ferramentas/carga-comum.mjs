// Parte comum das ferramentas de carga (gerar-carga-sql.mjs e carga-planilha.mjs): recebe os registros por
// entidade, passa-os pelo MESMO adaptador das funções do Fabric (rayfin/functions/src/sqlEntidades.ts) sobre um
// SQL emulado com as tabelas geradas de rayfin/data, e grava um script T-SQL com os INSERTs.
// Assim a separação em tabelas filhas, os textos longos e os limites de tamanho são os mesmos do app no Fabric.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { criarSqlEmulado } from "./sqlEmulado.mjs";

/**
 * @param {string} raiz pasta do projeto
 * @param {Array<[string, object[]]>} cargas [entidade, registros] — os registros já no formato do app (com id)
 * @param {{ destino: string, titulo: string, criadoPor?: string }} opcoes
 */
export async function gerarCargaSql(raiz, cargas, { destino, titulo, criadoPor = "carga-inicial" }) {
  const temp = path.join(raiz, "rayfin", ".temp");
  mkdirSync(temp, { recursive: true });
  const bundle = path.join(temp, "sqlEntidades.carga.mjs");
  await build({
    entryPoints: [path.join(raiz, "rayfin", "functions", "src", "sqlEntidades.ts")],
    bundle: true, format: "esm", platform: "node", target: "node20", outfile: bundle, logLevel: "error",
  });
  const { criarEntidades, ENTIDADES } = await import(pathToFileURL(bundle).href);

  const sql = await criarSqlEmulado(raiz);
  const sr = criarEntidades(sql, criadoPor);
  // os avisos do adaptador (campo inexistente, texto cortado) aparecem aqui e também no resumo
  const avisos = [];
  const warn = console.warn;
  console.warn = (...a) => avisos.push(a.join(" "));
  try {
    for (const [entidade, lista] of cargas) {
      if (!ENTIDADES[entidade]) throw new Error(`Entidade desconhecida: ${entidade}`);
      if (lista.length) await sr[entidade].importar(lista);
    }
  } finally {
    console.warn = warn;
  }

  const tipos = new Map(sql.catalogo.map(([, t, c, tipo]) => [`${t}.${c}`, tipo]));
  const literal = (tabela, col, v) => {
    if (v === null || v === undefined) return "NULL";
    const tipo = tipos.get(`${tabela}.${col}`);
    if (tipo === "bit") return v ? "1" : "0";
    if (["int", "decimal"].includes(tipo)) return String(Number(v));
    return `N'${String(v).replace(/'/g, "''")}'`;
  };
  const tabelas = sql.db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map((t) => ({ nome: t.name, linhas: sql.db.prepare(`SELECT * FROM [${t.name}]`).all() }))
    .filter((t) => t.linhas.length);

  const saida = [
    `-- ${titulo}`,
    `-- Gerado em ${new Date().toISOString()} por rayfin/ferramentas. Rode UMA vez no banco do app publicado.`,
    "-- Tudo numa transação: se algo falhar, nada é gravado. Recusa se alguma das tabelas já tiver dados.",
    "SET XACT_ABORT ON;",
    "SET NOCOUNT ON;",
    "",
    ...tabelas.map(
      (t) => `IF EXISTS (SELECT 1 FROM [dbo].[${t.nome}]) THROW 50000, N'A tabela ${t.nome} já tem dados: a carga não foi aplicada (nada foi gravado).', 1;`,
    ),
    "",
    "BEGIN TRANSACTION;",
  ];
  let total = 0;
  for (const { nome, linhas } of tabelas) {
    const cols = Object.keys(linhas[0]);
    saida.push("", `-- ${nome}: ${linhas.length} registro(s)`);
    for (let i = 0; i < linhas.length; i += 200) {
      const lote = linhas.slice(i, i + 200);
      saida.push(`INSERT INTO [dbo].[${nome}] (${cols.map((c) => `[${c}]`).join(", ")}) VALUES`);
      saida.push(lote.map((l) => `  (${cols.map((c) => literal(nome, c, l[c])).join(", ")})`).join(",\n") + ";");
    }
    total += linhas.length;
  }
  saida.push("", "COMMIT TRANSACTION;", `PRINT N'Carga concluída: ${total} registro(s).';`, "");
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, saida.join("\n"));
  return { total, tabelas: tabelas.map((t) => [t.nome, t.linhas.length]), avisos };
}
