// Executa uma regra de server/functions (as mesmas do servidor local) dentro de uma função do Fabric.
// Entrada e saída em JSON (texto) com um envelope { ok, data } | { ok: false, status, message }, para que o
// navegador receba o mesmo status/mensagem do servidor local (403 = sem acesso, 400 = validação etc.).
import { functions as regras } from "../../../server/functions/index.js";
import { exigir, getAccess } from "../../../server/lib/access.js";
import { HttpError } from "../../../server/lib/http.js";
import { criarContexto, type Ctx, type CtxFabric } from "./contexto.js";
import { ENTIDADES } from "./sqlEntidades.js";
import { VERSAO } from "./versao.gerado.js";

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
  // Carga pontual de cadastros (rayfin/ferramentas/carga-planilha.mjs): grava um lote mantendo ids e datas.
  // Registros cujo id já existe são pulados — rodar a carga de novo continua de onde parou, sem duplicar.
  async cargaDados(ctx, dados) {
    const a = await getAccess(ctx);
    exigir(a.isAdmin, "Acesso restrito aos administradores.");
    const entidade = String(dados.entidade || "");
    if (!ENTIDADES_CARGA.includes(entidade)) throw new HttpError(400, `Entidade não permitida na carga: ${entidade}`);
    const registros = Array.isArray(dados.registros) ? (dados.registros as Record<string, unknown>[]) : [];
    if (registros.length > 500) throw new HttpError(400, "Lote grande demais (máximo 500 registros).");
    if (registros.some((r) => !r || typeof r.id !== "string" || !r.id)) throw new HttpError(400, "Todo registro precisa de id.");
    const ids = registros.map((r) => String(r.id).toLowerCase());
    const existentes = new Set(
      ids.length ? (await ctx.sr[entidade].filter({ id: { $in: ids } })).map((r) => String(r.id).toLowerCase()) : [],
    );
    const novos = registros.filter((r) => !existentes.has(String(r.id).toLowerCase()));
    if (novos.length) await ctx.sr[entidade].importar(novos);
    return { entidade, inseridos: novos.length, jaExistiam: registros.length - novos.length };
  },
};

// cadastros que a carga pode gravar (inspeções, planos, usuários e logs ficam de fora)
const ENTIDADES_CARGA = [
  "Unidade", "Area", "Processo", "UnidadeAreaProcesso", "TipoDeInspecao", "Agendamento", "Pilar", "ItemSol", "ItemGrd", "ItemSgi",
  "Inspetor", "Auditor", "Responsavel", "ResponsavelSgi", "Facilitador", "Gestor", "Lider", "Vinculo",
];

// mesmo nome usado no registro das funções (scripts/gerar.mjs) e no navegador (src/api/fabricClient.js)
const nomeFabric = (nome: string) => nome.replace(/^admin\./, "gestao.").replace(/\.(\w)/g, (_, c: string) => c.toUpperCase());

// Admin › Diagnóstico: roda aqui DENTRO algumas regras somente de leitura e devolve o erro real de cada uma
// (mensagem, status, pilha, detalhes do SQL). Se aqui funcionam mas a chamada direta falha, o problema é a
// chamada da função pelo Fabric; se falham aqui, aparece a causa.
const TESTES_DIAGNOSTICO: [string, Record<string, unknown>][] = [
  ["contexto", {}],
  ["admin.indicadores", {}],
  ["admin.listarUsuarios", {}],
  ["admin.listarInspecoes", { ano: new Date().getFullYear(), mes: new Date().getMonth() + 1 }],
];
extras.diagnostico = async (ctx) => {
  const a = await getAccess(ctx);
  exigir(a.isAdmin, "Acesso restrito aos administradores.");
  const testes = [];
  for (const [nome, dados] of TESTES_DIAGNOSTICO) {
    const inicio = Date.now();
    try {
      const r = await todas[nome](ctx, dados);
      testes.push({ regra: nome, funcaoNoFabric: nomeFabric(nome), ok: true, ms: Date.now() - inicio, bytesResposta: JSON.stringify(r ?? null).length });
    } catch (e: any) {
      testes.push({
        regra: nome, funcaoNoFabric: nomeFabric(nome), ok: false, ms: Date.now() - inicio,
        erro: {
          nome: e?.name, mensagem: String(e?.message || e), status: e?.status, codigo: e?.code,
          sqlErrorNumber: e?.sqlErrorNumber, correlationId: e?.correlationId,
          pilha: String(e?.stack || "").split("\n").slice(0, 8).join("\n"),
        },
      });
    }
  }
  return {
    versaoFuncoes: VERSAO,
    usuario: ctx.user,
    funcoesRegistradas: Object.keys(todas).map(nomeFabric),
    testes,
  };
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
