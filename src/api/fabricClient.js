// Cliente do Fabric App (Rayfin) com a MESMA interface de src/api/base44Client.js — o resto do app não muda.
// Usado só no build do Fabric ("npm run build:fabric" / "npm run dev:fabric"): o vite.config.js troca
// "@/api/base44Client" por este arquivo quando o modo é "fabric".
//
//   base44.auth.me()                       -> função usuarioAtual (perfil vindo da tabela de usuários do app)
//   base44.functions.invoke("a.b", dados)  -> função aB (rayfin/functions), devolve { data } como o SDK do Base44
//   base44.entities.X.list(sort, limit)    -> função entidadesListar (telas do Admin; só administradores)
//   base44.integrations.Core.UploadFile()  -> Storage do app (pasta "arquivos"), devolve { file_url: "fabric://arquivos/..." }
//
// Login: dentro do portal do Fabric (app embutido) é automático; fora dele, o usuário clica em "Entrar com o Fabric"
// (o login abre uma aba do portal, por isso precisa partir de um clique).
import { browserSession } from "@microsoft/rayfin-auth";
import { ensureSignedInWithFabric, initEmbeddedAuth } from "@microsoft/rayfin-auth-provider-fabric";
import { RayfinClient, resolveRayfinConfig } from "@microsoft/rayfin-client";
import { functionsService } from "@microsoft/rayfin-functions";
import { storageService } from "@microsoft/rayfin-storage";
import { criarCacheArquivos } from "./cacheArquivos.js";

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

// Não existe usuário de teste no Fabric (o seletor só aparece no ambiente local).
export const devUser = { get: () => null, set: () => {} };

export const PREFIXO_ARQUIVO = "fabric://arquivos/";
const env = import.meta.env;

// ---------- cliente (criado uma vez, sob demanda) ----------
let pronto = null;
function iniciar() {
  pronto ??= (async () => {
    // No deploy, rayfin.config.json (publicado junto do site) traz URL, chave e IDs do Fabric; as variáveis
    // VITE_* valem para o desenvolvimento local (npm run dev:fabric com o .env.local gerado pelo "rayfin up").
    const { baseUrl, publishableKey, runtimeConfig } = await resolveRayfinConfig({
      apiUrl: env.VITE_RAYFIN_API_URL,
      publishableKey: env.VITE_RAYFIN_PUBLISHABLE_KEY,
      workspaceId: env.VITE_FABRIC_WORKSPACE_ID,
      itemId: env.VITE_FABRIC_ITEM_ID,
      portalUrl: env.VITE_FABRIC_PORTAL_URL,
      tenantId: env.VITE_FABRIC_TENANT_ID,
    });
    if (!baseUrl || !publishableKey) throw new ApiError(0, "Configuração do Fabric App ausente (URL da API / chave publicável). Rode \"rayfin up\".");
    const client = RayfinClient.create({
      baseUrl,
      publishableKey,
      runtimeConfig,
      auth: browserSession({ storage: true }),
      services: { functions: functionsService(), storage: storageService() },
    });
    const opcoesFabric = {
      workspaceId: runtimeConfig.workspaceId,
      projectId: runtimeConfig.itemId,
      fabricPortalUrl: runtimeConfig.portalUrl || "https://app.fabric.microsoft.com",
      tenantId: runtimeConfig.tenantId,
      returnOrigin: window.location.origin,
    };
    // embutido no portal do Fabric: entra sem clique (fora dele devolve null e nada acontece)
    await initEmbeddedAuth(client.auth, opcoesFabric).catch((e) => console.warn("[fabric] login embutido falhou:", e));
    return { client, opcoesFabric };
  })();
  pronto.catch(() => (pronto = null));
  return pronto;
}

const logado = (client) => !!client.auth.getSession?.()?.isAuthenticated;

// Erro de "precisa entrar": a tela (_authed.jsx) mostra o botão "Entrar com o Fabric".
const precisaEntrar = () => new ApiError(401, "Entre com sua conta do Microsoft Fabric para usar o app.", { precisaEntrar: true });

// ---------- funções ----------
// mesmo nome gerado por rayfin/functions/scripts/gerar.mjs: "admin.indicadores" -> "gestaoIndicadores"
// (no Fabric, funções cujo nome começa com "admin" falham com WorkloadException/NotFound)
const nomeFabric = (nome) => nome.replace(/^admin\./, "gestao.").replace(/\.(\w)/g, (_, c) => c.toUpperCase());

async function chamar(nome, dados) {
  const { client } = await iniciar();
  if (!logado(client)) throw precisaEntrar();
  const fn = client.functions[nomeFabric(nome)];
  if (!fn) throw new ApiError(404, `Função desconhecida: ${nome}`);
  let saida;
  try {
    saida = await fn.invoke({ dados: JSON.stringify(dados ?? {}), userAgent: navigator.userAgent }, { timeoutMs: 240_000 });
  } catch (e) {
    const status = Number(e?.status) || 0;
    if (status === 401) throw precisaEntrar();
    // detalhes completos do Fabric (Admin › Diagnóstico mostra tudo)
    const detalhes = { funcaoChamada: nomeFabric(nome), erro: e?.name, mensagem: e?.message, codigo: e?.code, status: e?.status, workload: e?.workload };
    throw new ApiError(status, e?.message || "Sem conexão com o servidor. Verifique sua internet e tente novamente.", detalhes);
  }
  const env = typeof saida === "string" ? JSON.parse(saida) : saida;
  if (!env?.ok) throw new ApiError(env?.status || 500, env?.message || "Erro no servidor.", env);
  return env.data;
}

function entity(nome) {
  const args = (a, b) => (a && typeof a === "object" ? [a.sort, a.limit] : [a, b]);
  const naoSuportado = () => Promise.reject(new ApiError(405, `No Fabric o app grava ${nome} somente pelas funções do servidor.`));
  return {
    list: (sort, limit) => {
      const [s, l] = args(sort, limit);
      return chamar("entidadesListar", { entidade: nome, sort: s, limit: l });
    },
    filter: naoSuportado,
    get: naoSuportado,
    create: naoSuportado,
    bulkCreate: naoSuportado,
    update: naoSuportado,
    delete: naoSuportado,
  };
}

// ---------- arquivos (Storage do app) ----------
const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
const limparNome = (n) =>
  String(n || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100);

async function enviar({ file, dataUrl, fileName }) {
  const { client } = await iniciar();
  if (!logado(client)) throw precisaEntrar();
  const blob = dataUrl ? await (await fetch(dataUrl)).blob() : file;
  if (blob.size > 25 * 1024 * 1024) throw new ApiError(413, "Arquivo maior que 25 MB.");
  const original = limparNome(fileName || file?.name);
  const ext = (/\.([a-z0-9]{1,10})$/i.exec(original)?.[1] || MIME_EXT[blob.type] || "bin").toLowerCase();
  const base = original.replace(/\.[^.]*$/, "").slice(0, 80);
  const ano = new Date().toISOString().slice(0, 7); // pastas por mês: 2026-12/...
  const caminho = `${ano}/${crypto.randomUUID()}${base ? `__${base}` : ""}.${ext}`;
  try {
    await client.storage.arquivos.upload(caminho, blob, { contentType: blob.type || "application/octet-stream" });
  } catch (e) {
    throw new ApiError(Number(e?.status) || 0, `Não foi possível enviar o arquivo: ${e?.message || e}`);
  }
  // quem enviou já tem o arquivo: guarda no cache e não precisa baixá-lo de novo para exibir
  cacheArquivos.guardar(caminho, blob);
  return { file_url: PREFIXO_ARQUIVO + caminho };
}

// Baixa um arquivo do Storage e devolve um endereço local (blob:) para <img src> ou link de download.
// Dois níveis de cache: os endereços blob: valem durante a sessão da página (cacheBlobs), e o arquivo em si fica
// guardado no navegador (Cache API, src/api/cacheArquivos.js) entre recarregamentos e abas: cada arquivo é
// baixado do Storage uma vez só. Seguro porque os arquivos nunca mudam (caminho com uuid, pasta sem "update").
const cacheArquivos = criarCacheArquivos({ nome: "sol-grd-sgi-arquivos-v1" });
const cacheBlobs = new Map();
export function urlDoArquivo(ref) {
  if (!String(ref || "").startsWith(PREFIXO_ARQUIVO)) return Promise.resolve(ref);
  if (!cacheBlobs.has(ref)) {
    const p = (async () => {
      const caminho = ref.slice(PREFIXO_ARQUIVO.length);
      let blob = await cacheArquivos.ler(caminho);
      if (!blob) {
        const { client } = await iniciar();
        const r = await client.storage.arquivos.download(caminho);
        const bruto = await new Response(r.stream).blob();
        blob = r.contentType ? new Blob([bruto], { type: r.contentType }) : bruto;
        cacheArquivos.guardar(caminho, blob);
      }
      return URL.createObjectURL(blob);
    })();
    p.catch(() => cacheBlobs.delete(ref));
    cacheBlobs.set(ref, p);
  }
  return cacheBlobs.get(ref);
}

// versão do site publicado (commit do build), para conferir se o deploy pegou
export const VERSAO_SITE = typeof __VERSAO_APP__ === "string" ? __VERSAO_APP__ : "desconhecida";

export const base44 = {
  isLocal: false,
  isFabric: true,
  auth: {
    me: () => chamar("usuarioAtual", {}),
    // Deve ser chamado num clique (abre a aba de login do portal do Fabric quando não está embutido).
    async login() {
      const { client, opcoesFabric } = await iniciar();
      await ensureSignedInWithFabric(client.auth, opcoesFabric);
    },
    async logout() {
      const { client } = await iniciar();
      await cacheArquivos.limpar(); // computador compartilhado: os arquivos guardados não ficam para o próximo usuário
      await client.auth.signOut().catch(() => {});
      window.location.href = "/";
    },
  },
  entities: new Proxy({}, { get: (_, nome) => (typeof nome === "string" ? entity(nome) : undefined) }),
  functions: {
    invoke: async (nome, dados) => ({ data: await chamar(nome, dados) }),
  },
  integrations: { Core: { UploadFile: enviar } },
};
