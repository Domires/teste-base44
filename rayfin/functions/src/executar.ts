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
    if (!ENTIDADES[entidade] || ["TextoLongo", "ItemInspecao", "MetricaInspecao"].includes(entidade)) throw new HttpError(404, `Entidade desconhecida: ${entidade}`);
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

// TESTE de envio de e-mail pelo Microsoft Graph (Admin › Diagnóstico). A função publicada declara o recurso
// "https://graph.microsoft.com" (scripts/gerar.mjs), e o Fabric emite o token para a IDENTIDADE DO APP (pela
// documentação do Rayfin, hoje o dono do item), não para quem chama. Aqui descobrimos:
//   1) se o token sai; 2) de que tipo ele é (de usuário: "scp"; de aplicativo: "roles") e que permissões traz;
//   3) se o Graph aceita enviar um e-mail com ele — sempre PARA o próprio admin logado (destino fixo).
// O token nunca é devolvido nem registrado; só alguns campos dele, para entender o resultado.
const GRAPH = "https://graph.microsoft.com";
function camposDoToken(token: string): Record<string, unknown> {
  try {
    const c = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    const pegar = ["aud", "tid", "idtyp", "appid", "azp", "app_displayname", "oid", "upn", "unique_name", "name", "scp", "roles"];
    return { ...Object.fromEntries(pegar.filter((k) => c[k] !== undefined).map((k) => [k, c[k]])), expiraEm: c.exp ? new Date(c.exp * 1000).toISOString() : null };
  } catch {
    return { aviso: "Não foi possível ler os campos do token (formato inesperado)." };
  }
}
extras.emailTesteGraph = async (ctx, dados) => {
  const a = await getAccess(ctx);
  exigir(a.isAdmin, "Acesso restrito aos administradores.");
  if (!ctx.tokenGraph) throw new HttpError(400, "Este teste só funciona na função publicada no Fabric.");
  let token: string;
  try {
    token = ctx.tokenGraph();
  } catch (e: any) {
    return { etapa: "token", ok: false, conclusao: "O Fabric não emitiu token do Microsoft Graph para a identidade do app.", erro: String(e?.message || e) };
  }
  const campos = camposDoToken(token);
  const scp = String(campos.scp || "").split(" ").filter(Boolean);
  const roles = Array.isArray(campos.roles) ? (campos.roles as string[]) : [];
  const tipo = campos.idtyp === "app" || (!scp.length && roles.length) ? "aplicativo" : "usuário";
  const temMailSend = scp.includes("Mail.Send") || roles.includes("Mail.Send");
  const remetente = String(dados.remetente || "").trim();
  // token de usuário envia como ele mesmo (/me); token de aplicativo precisa dizer de qual caixa sai
  const caixa = remetente ? `/users/${encodeURIComponent(remetente)}` : tipo === "usuário" ? "/me" : null;
  const base = { token: { obtido: true, tipo, temMailSend, ...campos }, destino: ctx.user.email };
  if (!caixa) {
    return { ...base, etapa: "envio", ok: false, conclusao: "O token é de aplicativo: informe o remetente (uma caixa de correio da empresa) e rode de novo." };
  }
  const url = `${GRAPH}/v1.0${caixa}/sendMail`;
  const corpo = {
    message: {
      subject: "Teste de e-mail — Programa SOL, GRD & SGI (Fabric)",
      body: { contentType: "HTML", content: `<p>E-mail de teste enviado pela função do Fabric App via Microsoft Graph.</p><p>${new Date().toISOString()}</p>` },
      toRecipients: [{ emailAddress: { address: ctx.user.email } }],
    },
    saveToSentItems: false,
  };
  const inicio = Date.now();
  let status = 0;
  let resposta = "";
  try {
    const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    status = r.status;
    resposta = (await r.text()).slice(0, 2000);
  } catch (e: any) {
    resposta = `Falha de rede ao chamar o Graph: ${String(e?.message || e)}`;
  }
  const ok = status === 202;
  return {
    ...base,
    etapa: "envio",
    ok,
    envio: { url, status, ms: Date.now() - inicio, resposta: resposta || null },
    conclusao: ok
      ? `Funcionou: o Graph aceitou o envio. Confira a caixa de ${ctx.user.email}.`
      : status === 401 || status === 403
        ? "O Graph recusou: o token não tem permissão para enviar e-mail por essa caixa (veja 'resposta' e 'scp'/'roles')."
        : "O envio não foi aceito (veja 'status' e 'resposta').",
  };
};

const todas: Record<string, Regra> = { ...(regras as Record<string, Regra>), ...extras };

export interface OpcoesExecucao {
  tokenGraph?: () => string;
}

export async function executar(nome: string, dadosJson: string, userAgent: string, rctx: CtxFabric, opcoes: OpcoesExecucao = {}): Promise<string> {
  let ctx: Ctx | null = null;
  try {
    const regra = todas[nome];
    if (!regra) throw new HttpError(404, `Função desconhecida: ${nome}`);
    const dados = dadosJson ? JSON.parse(dadosJson) : {};
    ctx = await criarContexto(rctx, userAgent);
    if (opcoes.tokenGraph) ctx.tokenGraph = opcoes.tokenGraph;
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
