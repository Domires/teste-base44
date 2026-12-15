// Executa uma regra de server/functions (as mesmas do servidor local) dentro de uma função do Fabric.
// Entrada e saída em JSON (texto) com um envelope { ok, data } | { ok: false, status, message }, para que o
// navegador receba o mesmo status/mensagem do servidor local (403 = sem acesso, 400 = validação etc.).
import { functions as regras } from "../../../server/functions/index.js";
import { exigir, getAccess } from "../../../server/lib/access.js";
import { HttpError } from "../../../server/lib/http.js";
import { criarContexto, type Ctx, type CtxFabric } from "./contexto.js";
import { ENTIDADES } from "./sqlEntidades.js";

export { configurarEnvioEmail, limparCachePerfis } from "./contexto.js";

type Regra = (ctx: Ctx, dados: Record<string, unknown>) => Promise<unknown>;

// Funções que só existem no Fabric (no servidor local são rotas próprias: /api/auth/me e /api/entities)
const extras: Record<string, Regra> = {
  // equivalente a base44.auth.me()
  async usuarioAtual(ctx) {
    return ctx.user;
  },
  // equivalente a base44.entities.<Entidade>.list(sort, limit) nas telas do Admin
  async entidadesListar(ctx, dados) {
    const a = await getAccess(ctx);
    exigir(a.isAdmin, "Acesso restrito aos administradores.");
    const entidade = String(dados.entidade || "");
    // ConfiguracaoEmail fica de fora: guarda a URL do fluxo de e-mail (segredo); as telas usam admin.obterConfigEmail
    if (!ENTIDADES[entidade] || ["TextoLongo", "ItemInspecao", "MetricaInspecao", "ConfiguracaoEmail"].includes(entidade)) throw new HttpError(404, `Entidade desconhecida: ${entidade}`);
    const limite = Math.min(Number(dados.limit) || 5000, 5000);
    return ctx.sr[entidade].list(typeof dados.sort === "string" ? dados.sort : undefined, limite);
  },
};

const todas: Record<string, Regra> = { ...(regras as Record<string, Regra>), ...extras };

export async function executar(nome: string, dadosJson: string, userAgent: string, rctx: CtxFabric): Promise<string> {
  let ctx: Ctx | null = null;
  try {
    const regra = todas[nome];
    if (!regra) throw new HttpError(404, `Função desconhecida: ${nome}`);
    const dados = dadosJson ? JSON.parse(dadosJson) : {};
    ctx = await criarContexto(rctx, userAgent);
    const data = await regra(ctx, dados ?? {});
    return JSON.stringify({ ok: true, data: data ?? null });
  } catch (e: any) {
    if (e?.name === "ZodError") {
      const message = e.issues?.map((i: { message: string }) => i.message).join("; ") || "Dados inválidos.";
      return JSON.stringify({ ok: false, status: 400, message });
    }
    const status = Number(e?.status) || 500;
    if (status >= 500) console.error(`[${nome}]`, e);
    return JSON.stringify({ ok: false, status, message: status >= 500 ? "Erro interno no servidor." : String(e?.message || e) });
  } finally {
    // gravações de log disparadas pelas regras (registrarAtividade) terminam antes da resposta
    if (ctx) await Promise.allSettled(ctx.pendentes);
  }
}
