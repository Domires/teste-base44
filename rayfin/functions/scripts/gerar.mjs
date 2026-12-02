// Gera os arquivos derivados das funções do Fabric (roda no "npm run build" desta pasta, antes do tsc):
//   src/function_app.ts   — um udf.func(...) por função chamada pelo frontend (src/lib/fns.js).
//                           O Rayfin exige cada registro escrito por extenso (nome literal + função inline),
//                           por isso o arquivo é gerado em vez de montado num laço.
//   src/modelos.gerado.ts — modelos HTML padrão dos e-mails (src/emails/*.html) como texto, porque o pacote
//                           das funções não leva arquivos soltos.
// Não edite os arquivos gerados: altere src/lib/fns.js / src/emails e rode "npm run build" (ou "npm run gerar").
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { limparModelo } from "../../../server/lib/emailUtil.js";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FUNCOES = path.resolve(AQUI, "..");
const RAIZ = path.resolve(FUNCOES, "..", "..");

// mesmo nome usado pelo frontend (src/api/fabricClient.js): "admin.indicadores" -> "adminIndicadores".
// Só letras e números, em camelCase: no Fabric, funções com "_" no nome davam "WorkloadException/NotFound"
// na chamada (os nomes com "_" são os das funções internas da plataforma, como rayfin_auth_claims).
export const nomeFabric = (nome) => nome.replace(/\.(\w)/g, (_, c) => c.toUpperCase());

const fns = readFileSync(path.join(RAIZ, "src", "lib", "fns.js"), "utf8");
const nomes = [...new Set([...fns.matchAll(/call\("([\w.]+)"\)/g)].map((m) => m[1]))];
// funções que só existem no Fabric (ver src/executar.ts)
const extras = ["usuarioAtual", "entidadesListar", "diagnostico"];
if (!nomes.length) throw new Error("Nenhuma função encontrada em src/lib/fns.js");
{
  const vistos = new Map();
  for (const n of [...nomes, ...extras]) {
    const f = nomeFabric(n);
    if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(f)) throw new Error(`Nome de função inválido para o Fabric: ${f} (${n})`);
    const k = f.toLowerCase();
    if (vistos.has(k)) throw new Error(`Funções com o mesmo nome no Fabric: ${vistos.get(k)} e ${n} -> ${f}`);
    vistos.set(k, n);
  }
}

const registro = (nome) => `udf.func(
  "${nomeFabric(nome)}",
  async (dados: string, userAgent: string, ctx: RayfinContext & WithSql): Promise<string> => executar("${nome}", dados, userAgent, ctx),
  [],
);`;

const app = `// ARQUIVO GERADO por scripts/gerar.mjs — não edite (altere src/lib/fns.js e rode "npm run build").
//
// Funções do Fabric App. Cada uma recebe os dados em JSON (texto) e devolve JSON com { ok, data } ou
// { ok: false, status, message }; a regra de negócio é a mesma do servidor local (server/functions/*.js),
// executada por src/executar.ts com o acesso a dados de src/sqlEntidades.ts.
import { UserDataFunctions, type RayfinContext, type WithSql } from "@microsoft/fabric-user-data-functions";
import { executar } from "./executar.js";

const udf = new UserDataFunctions();

${[...nomes, ...extras].map(registro).join("\n\n")}
`;
writeFileSync(path.join(FUNCOES, "src", "function_app.ts"), app);

const pastaEmails = path.join(RAIZ, "src", "emails");
const modelos = Object.fromEntries(
  readdirSync(pastaEmails)
    .filter((f) => f.endsWith(".html"))
    .map((f) => [f.replace(/\.html$/, ""), limparModelo(readFileSync(path.join(pastaEmails, f), "utf8"))]),
);
writeFileSync(
  path.join(FUNCOES, "src", "modelos.gerado.ts"),
  `// ARQUIVO GERADO por scripts/gerar.mjs a partir de src/emails/*.html — não edite.\nexport const MODELOS_EMAIL: Record<string, string> = ${JSON.stringify(modelos, null, 2)};\n`,
);
// versão das funções publicadas (aparece em Admin › Diagnóstico, para conferir se o deploy pegou)
let commit = "sem-git";
try {
  commit = execSync("git rev-parse --short HEAD", { cwd: RAIZ, encoding: "utf8" }).trim();
} catch {
  /* sem git */
}
writeFileSync(
  path.join(FUNCOES, "src", "versao.gerado.ts"),
  `// ARQUIVO GERADO por scripts/gerar.mjs — não edite.
export const VERSAO = ${JSON.stringify(`${commit} · ${new Date().toISOString()}`)};
`,
);
console.log(`[gerar] ${nomes.length + extras.length} funções em src/function_app.ts; ${Object.keys(modelos).length} modelo(s) de e-mail.`);
