// Monta o "ctx" que as regras de server/functions esperam — o mesmo formato do servidor local (server/index.js):
//   { user, sr, entities, email, userAgent, pendentes }
// a partir do contexto do Fabric (RayfinContext + SQL do app).
import type { RayfinContext, WithSql } from "@microsoft/fabric-user-data-functions";
import { HttpError } from "../../../server/lib/http.js";
import { MODELOS_EMAIL } from "./modelos.gerado.js";
import { criarEntidades, type Entidades } from "./sqlEntidades.js";

export type CtxFabric = RayfinContext & WithSql;

export interface Usuario {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "user";
}

export interface Ctx {
  user: Usuario;
  cacheAcesso: CacheAcesso;
  sr: Entidades;
  entities: Entidades;
  email: {
    enviar(msg: { to: string; subject: string; html: string }): Promise<{ sent: boolean; motivo?: string }>;
    modeloPadrao(nome: string): string;
  };
  userAgent: string;
  pendentes: Promise<unknown>[];
  // Só na função emailTesteGraph: token do Microsoft Graph emitido para a identidade do app (ver executar.ts)
  tokenGraph?: () => string;
}

// E-MAIL: ainda não há envio no Fabric (sem app registration no Entra ID para o Microsoft Graph).
// Solução prevista: chamar um fluxo do Power Automate (gatilho HTTP) a partir daqui — basta trocar esta função,
// mantendo o formato { sent, motivo }: um destinatário por chamada, como o envio local e o do Base44.
// Enquanto isso cada envio volta como "nao-configurado": a tela Disparos mostra a situação e a inspeção NÃO é
// marcada como "e-mail enviado".
type EnvioEmail = (msg: { to: string; subject: string; html: string }) => Promise<{ sent: boolean; motivo?: string }>;
let enviarEmail: EnvioEmail = async () => ({
  sent: false,
  motivo: "Envio de e-mail ainda não configurado no Fabric (pendente: fluxo do Power Automate).",
});
// Troca o envio de e-mail (usado pelo teste tests/rodar-e2e-fabric.mjs; servirá também para o fluxo do Power Automate).
export function configurarEnvioEmail(fn: EnvioEmail) {
  enviarEmail = fn;
}

function modeloPadrao(nome: string): string {
  const m = MODELOS_EMAIL[nome];
  if (m === undefined) throw new HttpError(500, `Modelo de e-mail "${nome}" não encontrado.`);
  return m;
}

// Administradores iniciais: e-mails separados por ";" ou "," no segredo ADMINS_INICIAIS
// (npx rayfin secret set ADMINS_INICIAIS). Quem estiver na lista entra sempre como admin; os demais
// administradores são definidos pelo próprio app (Admin › Usuários).
function adminsIniciais(rctx: CtxFabric): string[] {
  let valor: string | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- segredo opcional: ausente = lista vazia
    valor = rctx.getSecret("ADMINS_INICIAIS");
  } catch {
    valor = undefined;
  }
  return String(valor || "").split(/[;,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
}

// ---------- cache de perfis (por instância da função) ----------
// Cada chamada precisava de 4 consultas só para saber quem é o usuário: a linha dele em Usuarios (aqui) e
// Inspetor/Auditor/Vinculo (getAccess, server/lib/access.js). Uma instância da função atende várias chamadas
// seguidas; o resultado fica guardado por TTL_PERFIL_MS e é descartado na hora quando ESTA instância grava em
// alguma dessas tabelas. Outras instâncias podem ver a mudança de perfil com até TTL_PERFIL_MS de atraso.
// Só memória: não consulta nem grava nada a mais (não aumenta o consumo).
const TTL_PERFIL_MS = 60_000;
const TABELAS_DE_PERFIL = new Set(["User", "Usuario", "Inspetor", "Auditor", "Vinculo"]);
const usuarios = new Map<string, { ate: number; u: Record<string, any> | null }>();
const acessos = new Map<string, { ate: number; role: string; a: unknown }>();
export function limparCachePerfis() {
  usuarios.clear();
  acessos.clear();
}
const aoGravar = (entidade: string) => {
  if (TABELAS_DE_PERFIL.has(entidade)) limparCachePerfis();
};
export interface CacheAcesso {
  ler(email: string, role: string): unknown;
  guardar(email: string, role: string, a: unknown): void;
}
const cacheAcesso: CacheAcesso = {
  ler(email, role) {
    const x = acessos.get(email);
    return x && x.ate > Date.now() && x.role === role ? x.a : undefined;
  },
  guardar(email, role, a) {
    acessos.set(email, { ate: Date.now() + TTL_PERFIL_MS, role, a });
  },
};

export async function criarContexto(rctx: CtxFabric, userAgent: string): Promise<Ctx> {
  const claims = rctx.getClaims() as unknown as Record<string, unknown>;
  const email = String(claims.email || "").trim().toLowerCase();
  if (!email) throw new HttpError(401, "Não foi possível identificar o e-mail do usuário logado.");
  const sr = criarEntidades(rctx.sql, email, aoGravar);

  // Perfil do usuário (no Base44 vinha da plataforma; aqui, da tabela de usuários do app)
  const guardado = usuarios.get(email);
  let u = guardado && guardado.ate > Date.now() ? guardado.u : undefined;
  if (u === undefined) {
    [u] = await sr.User.filter({ email });
    u = u ?? null;
    usuarios.set(email, { ate: Date.now() + TTL_PERFIL_MS, u });
  }
  if (adminsIniciais(rctx).includes(email) && u?.role !== "admin") {
    u = u
      ? await sr.User.update(u.id, { role: "admin" })
      : await sr.User.create({ email, full_name: String(claims.name || email), role: "admin" });
  }
  const user: Usuario = u
    ? { id: u.id, email, full_name: u.full_name || email, role: u.role === "admin" ? "admin" : "user" }
    // usuário com acesso ao app no Fabric, mas sem cadastro: perfil comum (o acesso vem dos cadastros e vínculos)
    : { id: rctx.user.id, email, full_name: String(claims.name || email), role: "user" };

  return {
    user,
    cacheAcesso,
    sr,
    // As regras só usam o acesso de serviço (sr) depois de checar o perfil; não há outro cliente "como o usuário".
    entities: sr,
    email: { enviar: (msg) => enviarEmail(msg), modeloPadrao },
    userAgent: String(userAgent || "").slice(0, 500),
    pendentes: [],
  };
}
