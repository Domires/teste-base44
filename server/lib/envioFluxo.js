// Envio de e-mail por um fluxo do Power Automate (gatilho "Quando uma solicitação HTTP é recebida").
// O admin cola a URL do gatilho em Admin › Configurar e-mails › Envio; com ela configurada, TODOS os ambientes
// (servidor local, Fabric e Base44) enviam por aqui. Sem ela, vale o envio padrão do ambiente (ctx.email.enviar).
//
// Corpo enviado ao fluxo (JSON), UM destinatário por chamada (mesma regra do envio local e do Base44):
//   { "destinatarios": "fulano@empresa.com", "assunto": "...", "corpo": "<html>..." }
// A URL contém a assinatura que autoriza o gatilho (sig=...): ela é um SEGREDO. As telas do app só recebem o resumo
// (servidor, sem a assinatura), e ela não vai para o Log nem para mensagens de erro.
import { falha } from "./http.js";

export const LIMITE_URL = 2000;
const TEMPO_MS = 60_000;

const ehLocal = (host) => host === "localhost" || host === "127.0.0.1" || host === "[::1]";

// Valida a URL colada pelo admin: https (http só para localhost, nos testes).
export function validarEndpoint(texto) {
  const s = String(texto || "").trim();
  if (!s) falha("Informe a URL do gatilho HTTP do fluxo.");
  if (s.length > LIMITE_URL) falha(`URL com mais de ${LIMITE_URL} caracteres.`);
  let u;
  try {
    u = new URL(s);
  } catch {
    falha("URL inválida. Copie a \"URL HTTP\" do gatilho do fluxo (começa com https://).");
  }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && ehLocal(u.hostname))) falha("A URL do gatilho precisa começar com https://.");
  if (u.username || u.password) falha("A URL não pode ter usuário e senha.");
  return u.toString();
}

// O que as telas mostram: servidor + início do caminho, sem a query (onde fica a assinatura).
export function resumoEndpoint(url) {
  try {
    const u = new URL(url);
    const caminho = u.pathname.length > 40 ? `${u.pathname.slice(0, 40)}…` : u.pathname;
    return `${u.protocol}//${u.host}${caminho}${u.search ? " (assinatura oculta)" : ""}`;
  } catch {
    return "(URL inválida)";
  }
}

// Mesmo contrato de ctx.email.enviar: { sent: true } ou lança erro (o lote segue e o erro vai para o Log).
export async function enviarPorFluxo(url, { to, subject, html }) {
  const destinatario = String(to || "").trim();
  if (!destinatario) throw new Error("Destinatário não informado.");
  let r;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destinatarios: destinatario, assunto: subject, corpo: html }),
      signal: AbortSignal.timeout(TEMPO_MS),
    });
  } catch (e) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new Error(`O fluxo do Power Automate não respondeu em ${TEMPO_MS / 1000} s.`);
    // sem a URL na mensagem (tem a assinatura)
    throw new Error(`Não foi possível chamar o fluxo do Power Automate (${e?.cause?.code || e?.name || "erro de rede"}).`);
  }
  if (!r.ok) {
    const texto = (await r.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 300);
    throw new Error(`O fluxo do Power Automate respondeu ${r.status}${texto ? `: ${texto}` : ""}.`);
  }
  return { sent: true };
}
