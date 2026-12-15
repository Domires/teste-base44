// Servidor de TESTE do caminho Fabric: expõe a mesma API do servidor local (/api/functions, /api/entities, /api/auth/me),
// mas executando as funções do Fabric App (rayfin/functions/src/executar.ts, empacotado com esbuild como no deploy)
// sobre o SQL emulado (sqlEmulado.mjs). Permite rodar tests/e2e-api.mjs contra o código que vai para o Fabric.
//   - /api/entities: leitura com as MESMAS regras de leitura geradas para o Fabric (rayfin/data); gravação recusada (403),
//     porque no Fabric o navegador só grava pelas funções.
//   - Upload (/api/integrations, /uploads): repassado ao servidor local (no Fabric o arquivo vai direto ao Storage).
// Uso: node tests/fabric/servidor.mjs <porta> <pasta-temporária> <url-do-servidor-local>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { build } from "esbuild";
import { criarSqlEmulado } from "../../rayfin/ferramentas/sqlEmulado.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const [porta, pasta, urlLocal] = process.argv.slice(2);
mkdirSync(pasta, { recursive: true });

// 1) empacota as funções do Fabric (mesmas opções principais do bundler do CLI: esm, node, bundle)
const saida = path.join(pasta, "funcoes-fabric.mjs");
await build({
  stdin: {
    contents: `export { executar, configurarEnvioEmail, limparCachePerfis } from "./rayfin/functions/src/executar.ts";\nexport { criarEntidades } from "./rayfin/functions/src/sqlEntidades.ts";`,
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
const { executar, configurarEnvioEmail, limparCachePerfis, criarEntidades } = await import(pathToFileURL(saida).href);

// e-mail: o Fabric ainda não envia (stub "nao-configurado"); no teste usamos o envio SMTP local para conferir o resto do fluxo
const { sendEmail } = await import(pathToFileURL(path.join(RAIZ, "server", "lib", "email.js")).href);
configurarEnvioEmail(sendEmail);

// 2) banco emulado + carga inicial copiada do banco local (server/seed.js rodou em <pasta>/local)
const sql = await criarSqlEmulado(RAIZ);
const sr = criarEntidades(sql, "seed");
const local = new DatabaseSync(path.join(pasta, "local", "app.db"));
for (const { name } of local.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'e_%'").all()) {
  const entidade = name.slice(2);
  const linhas = local.prepare(`SELECT * FROM ${name}`).all().map((r) => ({ ...JSON.parse(r.data), id: r.id, created_date: r.created_date, updated_date: r.updated_date, created_by: r.created_by }));
  if (linhas.length) await sr[entidade].importar(linhas);
}
local.close();

// 3) API no formato do servidor local
const app = express();
app.use(express.json({ limit: "36mb" }));
const emailDe = (req) => String(req.headers["x-dev-user"] || "admin@sol.local").toLowerCase();
const rctx = (req) => ({
  getClaims: () => ({ sub: `sub-${emailDe(req)}`, email: emailDe(req), role: "authenticated" }),
  user: { id: `sub-${emailDe(req)}` },
  sql,
  getSecret: () => undefined,
});
async function chamar(req, nome, dados) {
  const env = JSON.parse(await executar(nome, JSON.stringify(dados ?? {}), String(req.headers["user-agent"] || ""), rctx(req)));
  return env;
}
const responder = (res, env) => (env.ok ? res.json({ data: env.data }) : res.status(env.status).json({ message: env.message }));

app.post("/api/functions/:nome", async (req, res) => responder(res, await chamar(req, req.params.nome, req.body)));
app.get("/api/auth/me", async (req, res) => {
  const env = await chamar(req, "usuarioAtual", {});
  return env.ok ? res.json(env.data) : res.status(env.status).json({ message: env.message });
});

// leitura direta: admin lê tudo (como entidadesListar); os demais, com as regras de leitura do Fabric (rayfin/data)
const LEITURA = {
  Inspecao: "InspetorEmail", PlanoDeAcao: "ResponsavelEmail", LogAuditoria: "UserEmail", User: "email", Usuario: "email",
  ConfiguracaoEmail: "created_by", ItemInspecao: "created_by", MetricaInspecao: "created_by", TextoLongo: "created_by",
};
async function podeLer(req, entidade, reg) {
  const me = await chamar(req, "usuarioAtual", {});
  if (me.data?.role === "admin") return true;
  const campo = LEITURA[entidade];
  return !campo || String(reg[campo] || "").toLowerCase() === emailDe(req);
}
app.get("/api/entities/:e", async (req, res) => {
  try {
    const q = req.query.q ? JSON.parse(req.query.q) : {};
    const regs = await sr[req.params.e].filter(q, req.query.sort, req.query.limit ? Number(req.query.limit) : undefined);
    const vis = [];
    for (const r of regs) if (await podeLer(req, req.params.e, r)) vis.push(r);
    res.json(vis);
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});
app.get("/api/entities/:e/:id", async (req, res) => {
  try {
    const r = await sr[req.params.e].get(req.params.id);
    if (!(await podeLer(req, req.params.e, r))) return res.status(404).json({ message: "Não encontrado." });
    res.json(r);
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});
// Gravação direta: no Fabric o navegador NUNCA grava nas entidades (só pelas funções) — não-admin recebe 403 como lá.
// Para o admin a rota fica aberta só neste servidor de teste, porque o e2e-api.mjs a usa para montar cenários
// (ex.: simular a virada de ano movendo uma auditoria para o ano anterior).
app.all(["/api/entities/:e", "/api/entities/:e/:id"], async (req, res) => {
  const me = await chamar(req, "usuarioAtual", {});
  if (me.data?.role !== "admin") return res.status(403).json({ message: "No Fabric o navegador não grava direto nas entidades (só pelas funções)." });
  try {
    limparCachePerfis(); // gravação direta (só neste servidor de teste) não passa pelas funções: descarta perfis guardados
    const e = sr[req.params.e];
    if (req.method === "POST") return res.json(Array.isArray(req.body) ? await e.bulkCreate(req.body) : await e.create(req.body || {}));
    if (req.method === "PUT") return res.json(await e.update(req.params.id, req.body || {}));
    if (req.method === "DELETE") return res.json(await e.delete(req.params.id));
    res.status(405).json({ message: "Método não suportado." });
  } catch (e) {
    res.status(e.status || 500).json({ message: e.message });
  }
});

// upload: repassado ao servidor local
app.all(["/api/integrations/*rest", "/uploads/*rest"], async (req, res) => {
  const r = await fetch(urlLocal + req.originalUrl, {
    method: req.method,
    headers: { "content-type": "application/json", "x-dev-user": emailDe(req) },
    body: req.method === "GET" ? undefined : JSON.stringify(req.body),
  });
  for (const h of ["content-type", "content-disposition", "x-content-type-options"]) if (r.headers.get(h)) res.setHeader(h, r.headers.get(h));
  res.status(r.status).send(Buffer.from(await r.arrayBuffer()));
});

app.listen(Number(porta), () => {
  writeFileSync(path.join(pasta, "pronto"), "1");
  console.log(`[fabric-teste] pronto na porta ${porta} (${sql.stats.consultas} consultas, ${sql.stats.comandos} comandos na carga)`);
});
process.on("exit", () => console.log(`[fabric-teste] total: ${sql.stats.consultas} consultas, ${sql.stats.comandos} comandos SQL`));
