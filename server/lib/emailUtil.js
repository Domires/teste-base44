// Funções de e-mail sem dependência de ambiente (sem fs/nodemailer): usadas pelas regras em server/functions
// tanto no servidor local quanto nas funções do Fabric (rayfin/functions).
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Remove o comentário de documentação do topo do modelo HTML (src/emails/<nome>.html).
export const limparModelo = (html) => String(html).replace(/^(<!doctype html>\s*)<!--[\s\S]*?-->\s*/i, "$1");

// MODO TESTE (configurado pelo Admin em Programação › Configurar e-mails — entidade ConfiguracaoEmail):
// o e-mail vai SOMENTE para os destinatários de teste; o assunto ganha "[TESTE]" e o corpo mostra para quem iria de verdade.
export function marcarTeste(subject, html, originais) {
  const aviso = `<div style="margin:0 0 16px;padding:10px 14px;border:1px solid #f59e0b;background:#fffbeb;color:#92400e;font:13px/1.45 Arial,sans-serif;border-radius:8px">
<b>E-mail de teste</b> — no envio real iria para: ${esc(originais.join("; "))}</div>`;
  const corpo = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m) => m + aviso) : aviso + html;
  return { subject: `[TESTE] ${subject}`, html: corpo };
}
