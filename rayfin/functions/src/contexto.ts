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
  sr: Entidades;
  entities: Entidades;
  email: {
    enviar(msg: { to: string; subject: string; html: string }): Promise<{ sent: boolean; motivo?: string }>;
    modeloPadrao(nome: string): string;
  };
  userAgent: string;
  pendentes: Promise<unknown>[];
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

export async function criarContexto(rctx: CtxFabric, userAgent: string): Promise<Ctx> {
  const claims = rctx.getClaims() as unknown as Record<string, unknown>;
  const email = String(claims.email || "").trim().toLowerCase();
  if (!email) throw new HttpError(401, "Não foi possível identificar o e-mail do usuário logado.");
  const sr = criarEntidades(rctx.sql, email);

  // Perfil do usuário (no Base44 vinha da plataforma; aqui, da tabela de usuários do app)
  let [u] = await sr.User.filter({ email });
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
    sr,
    // As regras só usam o acesso de serviço (sr) depois de checar o perfil; não há outro cliente "como o usuário".
    entities: sr,
    email: { enviar: (msg) => enviarEmail(msg), modeloPadrao },
    userAgent: String(userAgent || "").slice(0, 500),
    pendentes: [],
  };
}
