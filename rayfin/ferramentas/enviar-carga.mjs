// Envia uma carga de cadastros direto para o Fabric App publicado, pela função "cargaDados" (só administradores),
// em lotes. Usa o login do Rayfin CLI ("npm run rayfin -- login") e os dados do deploy em rayfin/.env
// (gravados pelo "rayfin up"): não precisa conectar no banco.
// Ids que já existem no app são pulados, então rodar de novo continua de onde parou sem duplicar.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { RayfinClient, suppliedToken } from "@microsoft/rayfin-client";
import { functionsService } from "@microsoft/rayfin-functions";

// mesmo escopo que o "rayfin dev" usa para entrar no app com o login do CLI (@microsoft/rayfin-local-dev)
const ESCOPO = "https://analysis.windows.net/powerbi/api/Item.Execute.All";
const LOTE_MAX_REGISTROS = 200;
const LOTE_MAX_BYTES = 1_000_000; // bem abaixo do limite de parâmetros das funções do Fabric

function lerEnv(arq) {
  if (!existsSync(arq)) return {};
  const out = {};
  for (const linha of readFileSync(arq, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linha);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

function lotes(lista) {
  const out = [];
  let atual = [];
  let bytes = 0;
  for (const r of lista) {
    const b = Buffer.byteLength(JSON.stringify(r));
    if (atual.length && (atual.length >= LOTE_MAX_REGISTROS || bytes + b > LOTE_MAX_BYTES)) {
      out.push(atual);
      atual = [];
      bytes = 0;
    }
    atual.push(r);
    bytes += b;
  }
  if (atual.length) out.push(atual);
  return out;
}

/**
 * @param {string} raiz pasta do projeto
 * @param {Array<[string, object[]]>} cargas [entidade, registros] na ordem de gravação
 * @param {{ api?: string, chave?: string }} opcoes
 */
export async function enviarCarga(raiz, cargas, opcoes = {}) {
  const env = { ...lerEnv(path.join(raiz, "rayfin", ".env")), ...process.env };
  const apiUrl = String(opcoes.api || env.RAYFIN_PUBLIC_API_URL || env.VITE_RAYFIN_API_URL || "").replace(/\/+$/, "");
  const chave = opcoes.chave || env.RAYFIN_PUBLIC_PUBLISHABLE_KEY || env.VITE_RAYFIN_PUBLISHABLE_KEY;
  if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(apiUrl) || !chave) {
    throw new Error(
      "Não achei os dados do app publicado (RAYFIN_PUBLIC_API_URL e RAYFIN_PUBLIC_PUBLISHABLE_KEY em rayfin/.env).\n" +
        "Rode o comando no computador/pasta onde você fez o \"rayfin up\", ou rode \"npm run rayfin -- up status\" para ver\n" +
        "esses valores e passe-os com --api <url> --chave <chave>.",
    );
  }

  // 1) token do Entra pelo login do Rayfin CLI (abre o login se ainda não houver sessão)
  const { getAuthenticatedToken } = await import("@microsoft/rayfin-cli/_internal/auth");
  const entra = await getAuthenticatedToken([ESCOPO], env.RAYFIN_TENANT_ID ? { tenantId: env.RAYFIN_TENANT_ID } : undefined);

  // 2) troca pelo token do app (mesma rota que o login do site usa)
  const resp = await fetch(`${apiUrl}/api/auth/v1/brokered/token`, {
    method: "POST",
    headers: { authorization: `Bearer ${entra.token}`, "X-Publishable-Key": chave },
    redirect: "error",
  });
  if (!resp.ok) {
    const corpo = await resp.text().catch(() => "");
    throw new Error(`O app recusou o login (HTTP ${resp.status}). ${corpo.slice(0, 300)}`);
  }
  const sessao = await resp.json();
  if (!sessao?.accessToken) throw new Error("O app não devolveu um token de acesso.");

  const client = RayfinClient.create({
    baseUrl: apiUrl,
    publishableKey: chave,
    auth: suppliedToken({ accessToken: sessao.accessToken }),
    services: { functions: functionsService() },
  });
  const chamar = async (nome, dados) => {
    const fn = client.functions[nome];
    // o SDK registra cada requisição com console.debug; aqui só atrapalha o progresso
    const debug = console.debug;
    console.debug = () => {};
    let saida;
    try {
      saida = await fn.invoke({ dados: JSON.stringify(dados ?? {}), userAgent: "carga-planilha" }, { timeoutMs: 240_000 });
    } finally {
      console.debug = debug;
    }
    const env = typeof saida === "string" ? JSON.parse(saida) : saida;
    if (!env?.ok) throw new Error(`${nome}: ${env?.message || "erro no servidor"} (status ${env?.status ?? "?"})`);
    return env.data;
  };

  // 3) confere quem está entrando
  const eu = await chamar("contexto");
  console.log(`\nConectado ao app como ${eu.email}${eu.isAdmin ? " (administrador)" : ""}.`);
  if (!eu.isAdmin) throw new Error("Sua conta não é administradora do app (veja o segredo ADMINS_INICIAIS no FABRIC.md).");

  // 4) envia em lotes, na ordem (cadastros base antes dos que apontam para eles)
  let inseridos = 0;
  let jaExistiam = 0;
  for (const [entidade, lista] of cargas) {
    let ins = 0;
    let exi = 0;
    for (const lote of lotes(lista)) {
      const r = await chamar("cargaDados", { entidade, registros: lote });
      ins += r.inseridos;
      exi += r.jaExistiam;
      process.stdout.write(`\r  ${entidade.padEnd(22)} ${ins + exi}/${lista.length}`);
    }
    console.log(`\r  ${entidade.padEnd(22)} ${String(ins).padStart(5)} novos${exi ? ` · ${exi} já existiam` : ""}   `);
    inseridos += ins;
    jaExistiam += exi;
  }
  return { inseridos, jaExistiam };
}
