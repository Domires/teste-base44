// Roda tests/e2e-api.mjs contra as FUNÇÕES DO FABRIC APP (rayfin/functions), sem deploy:
//   - um servidor local (server/index.js) com banco novo faz a carga inicial e atende o upload;
//   - tests/fabric/servidor.mjs empacota as funções do Fabric com esbuild e as executa sobre um SQL emulado
//     (SQLite com as tabelas que o Rayfin gera de rayfin/data), copiando a carga inicial do servidor local.
// Pré-requisito: rayfin compilado (node node_modules/typescript/bin/tsc -b rayfin).
// Uso: npm run test:fabric
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { iniciarSmtpTeste } from "../smtp-teste.mjs";

const PROJ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PASTA = mkdtempSync(path.join(os.tmpdir(), "sol-grd-sgi-fabric-"));
const esperar = async (cond, ms = 30000) => {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
};
const vivo = (url) => fetch(url).then(() => true, () => false);

const smtp = await iniciarSmtpTeste(path.join(PASTA, "outbox"));
const envSmtp = { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.porta), SMTP_SECURE: "false", SMTP_USER: "", SMTP_FROM: "sol-grd-sgi@teste.local" };
const logs = { local: "", fabric: "" };
const iniciar = (nome, args, env) => {
  const p = spawn(process.execPath, args, { cwd: PROJ, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  p.stdout.on("data", (d) => (logs[nome] += d));
  p.stderr.on("data", (d) => (logs[nome] += d));
  return p;
};

const local = iniciar("local", ["server/index.js"], { API_PORT: "3096", DATA_DIR: path.join(PASTA, "local"), ...envSmtp });
let fabric;
let codigo = 1;
try {
  if (!(await esperar(() => vivo("http://localhost:3096/api/auth/me")))) throw new Error("servidor local não subiu");
  fabric = iniciar("fabric", ["tests/fabric/servidor.mjs", "3097", PASTA, "http://localhost:3096"], { DATA_DIR: PASTA, ...envSmtp });
  if (!(await esperar(() => existsSync(path.join(PASTA, "pronto")), 120000))) throw new Error("servidor de teste do Fabric não subiu");
  console.log(logs.fabric.trim());
  codigo = await new Promise((r) =>
    spawn(process.execPath, [path.join(PROJ, "tests", "e2e-api.mjs")], { stdio: "inherit", env: { ...process.env, API: "http://localhost:3097" } }).on("exit", r),
  );
  // função "diagnostico" (Admin › Diagnóstico): responde para o admin, recusa os demais, e as regras testadas passam
  const diag = async (email) => {
    const r = await fetch("http://localhost:3097/api/functions/diagnostico", { method: "POST", headers: { "content-type": "application/json", "x-dev-user": email }, body: "{}" });
    return { status: r.status, corpo: await r.json() };
  };
  const dAdmin = await diag("admin@sol.local");
  const dInsp = await diag("inspetor@sol.local");
  const okDiag = dAdmin.status === 200 && dAdmin.corpo.data.testes.length === 4 && dAdmin.corpo.data.testes.every((t) => t.ok)
    && dAdmin.corpo.data.funcoesRegistradas.every((n) => /^[a-zA-Z][a-zA-Z0-9]*$/.test(n)) && dInsp.status === 403;
  console.log(`${okDiag ? "OK  " : "FALHA"} diagnóstico: ${dAdmin.corpo.data?.testes?.map((t) => `${t.funcaoNoFabric}=${t.ok ? "ok" : "erro"}`).join(" ")} · não-admin ${dInsp.status}`);
  if (!okDiag) codigo = codigo || 1;
} catch (e) {
  console.error(e.message);
} finally {
  fabric?.kill();
  local.kill();
  smtp.fechar();
  const erros = logs.fabric.split("\n").filter((l) => /Error|erro|\[dados\]/i.test(l));
  if (erros.length) console.log(`\n[fabric] ${erros.length} linha(s) de aviso/erro:\n${erros.slice(0, 20).join("\n")}`);
  if (codigo !== 0 && !erros.length) console.log(logs.fabric.slice(-3000));
}
console.log(`\nAPI pelas funções do Fabric: ${codigo === 0 ? "OK" : "FALHOU"}`);
process.exitCode = codigo === 0 ? 0 : 1; // sem process.exit(): no Windows ele aborta enquanto os processos filhos fecham
