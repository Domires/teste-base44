import { nomeFabric } from "../../src/lib/nomeFuncao.js";

// Equivalente ao RegistrarAtividade_sp chamado pelos fluxos do Power Automate.
// Grava pela própria camada de entidades (ctx.sr), então funciona no servidor local e nas funções do Fabric.
// Não interrompe a função se falhar. A gravação entra em ctx.pendentes: quem hospeda a função espera essas
// promessas antes de responder (nas funções do Fabric o processo pode ser congelado logo após a resposta).

function sistemaOperacional(ua = "") {
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ios/i.test(ua)) return "iOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os/i.test(ua)) return "MacOS";
  if (/linux/i.test(ua)) return "Linux";
  return "Desconhecido";
}

// O campo Modelo cabe numa coluna de até 4000 caracteres no banco do Fabric (NVARCHAR(4000)).
export const MAX_MODELO_LOG = 3900;

export function registrarAtividade(ctx, { aplicacao, acao, funcao, modelo, status = true, descricao }) {
  const ua = String(ctx.userAgent ?? ctx.req?.headers?.["user-agent"] ?? "");
  const p = Promise.resolve()
    .then(() => ctx.sr.LogAuditoria.create({
      Aplicacao: aplicacao,
      Acao: String(acao || "").slice(0, 400),
      Funcao: nomeFabric(funcao), // nome publicado no Fabric (admin.x -> gestaoX), igual em todo ambiente
      Modelo: modelo ? JSON.stringify(modelo).slice(0, MAX_MODELO_LOG) : "",
      Status: !!status,
      Descricao: String(descricao || (status ? "Sucesso" : "Erro")).slice(0, 1000),
      Data: new Date().toISOString(),
      UserName: ctx.user?.full_name || "",
      UserEmail: ctx.user?.email || "",
      SistemaOperacional: sistemaOperacional(ua),
      UserAgent: ua.slice(0, 500),
    }))
    .catch((e) => console.error("[log] falha ao registrar atividade", e));
  if (Array.isArray(ctx.pendentes)) ctx.pendentes.push(p);
  return p;
}
