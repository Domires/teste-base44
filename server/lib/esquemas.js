// Esquema das entidades para o servidor local, lido de rayfin/data/*.ts: a MESMA fonte das tabelas do Fabric App.
// Assim as tabelas são descritas num lugar só. Para cada entidade:
//   campos: { Nome: { tipo, opcional, padrao, valores } }   (tipo = text | int | decimal | boolean | set | uuid)
//   obrigatorios: campos sem "optional" (fora id e metadados)
//   leitura: campo comparado com o e-mail de quem está logado (policy claims.email.eq(item.X)); null = qualquer logado
// Os arquivos seguem um formato fixo (um campo por linha, com o decorador do @microsoft/rayfin-core), então basta
// ler o texto: o servidor local não precisa compilar o TypeScript.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DATA_DIR_RAYFIN } from "./paths.js";

const META = new Set(["id", "created_date", "updated_date", "created_by"]);

function lerValor(txt) {
  if (txt === "true" || txt === "false") return txt === "true";
  if (/^-?\d+(\.\d+)?$/.test(txt)) return Number(txt);
  return txt.replace(/^['"]|['"]$/g, "");
}

function lerEntidade(fonte, arquivo) {
  const classe = /export class (\w+)/.exec(fonte)?.[1];
  if (!classe || !/@entity\(/.test(fonte)) return null;
  const campos = {};
  const campo = /^\s*@(\w+)\(([^)]*)\)\s+(\w+)([!?]):/gm;
  for (let m; (m = campo.exec(fonte)); ) {
    const [, tipo, args, nome, marca] = m;
    const padrao = /default:\s*([^,}\s]+)/.exec(args)?.[1];
    campos[nome] = {
      tipo,
      opcional: marca === "?" || /optional:\s*true/.test(args),
      ...(padrao !== undefined && { padrao: lerValor(padrao) }),
      ...(tipo === "set" && { valores: [...args.matchAll(/'([^']*)'|"([^"]*)"/g)].map((v) => v[1] ?? v[2]) }),
    };
  }
  if (!Object.keys(campos).length) throw new Error(`rayfin/data/${arquivo}: nenhum campo reconhecido em ${classe}`);
  return {
    nome: classe,
    campos,
    obrigatorios: Object.entries(campos).filter(([n, c]) => !c.opcional && !META.has(n)).map(([n]) => n),
    leitura: /claims\.email\.eq\(item\.(\w+)\)/.exec(fonte)?.[1] ?? null,
  };
}

export const esquemas = Object.fromEntries(
  readdirSync(DATA_DIR_RAYFIN)
    .filter((f) => f.endsWith(".ts") && f !== "schema.ts")
    .map((f) => lerEntidade(readFileSync(path.join(DATA_DIR_RAYFIN, f), "utf8"), f))
    .filter(Boolean)
    .map((e) => [e.nome, e]),
);
// As regras usam "User" (nome do SDK); a tabela no Fabric é Usuario (igual em rayfin/functions/src/sqlEntidades.ts).
esquemas.User = esquemas.Usuario;
