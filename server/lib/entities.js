// Camada de entidades do servidor local, com a mesma interface usada pelas regras (server/functions):
//   entities.Nome.list(sort, limit) / filter(query, sort, limit) / get(id)
//   create(data) / bulkCreate([...]) / update(id, data) / delete(id) / deleteMany(query)
// O esquema vem de rayfin/data/*.ts (lib/esquemas.js), o mesmo das tabelas do Fabric App. O acesso também segue o Fabric:
//   - leitura: administrador lê tudo (como a função entidadesListar); os demais, pela regra de leitura da entidade
//     (@authenticated('read'), com ou sem policy pelo e-mail);
//   - gravação: no Fabric o navegador nunca grava direto nas entidades, só pelas funções (que usam o acesso de serviço).
//     Aqui o administrador ainda pode gravar direto, porque os testes usam isso para montar cenários.
import { store } from "./db.js";
import { esquemas } from "./esquemas.js";
import { HttpError } from "./http.js";
import { eq, matches, parseArgs, sortRecords } from "./consulta.js";

export { matches };

// ---------- regras de acesso (as mesmas do Fabric) ----------
function podeLer(name, user, record) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const campo = esquemas[name]?.leitura;
  return !campo || (record ? eq(record[campo], user.email) : false);
}
const podeGravar = (user) => user?.role === "admin";

// ---------- validação ----------
function validate(name, data, { partial = false } = {}) {
  const esquema = esquemas[name];
  if (!esquema) return;
  if (!partial) {
    for (const r of esquema.obrigatorios) {
      if (data[r] === undefined || data[r] === null || data[r] === "") throw new HttpError(400, `${name}: campo obrigatório "${r}" não informado.`);
    }
  }
  for (const [k, v] of Object.entries(data)) {
    const c = esquema.campos[k];
    if (!c || v === null || v === undefined || v === "") continue;
    if (c.valores && !c.valores.includes(v)) throw new HttpError(400, `${name}: valor inválido para "${k}".`);
    if ((c.tipo === "int" || c.tipo === "decimal") && typeof v !== "number") data[k] = Number(v);
    if (c.tipo === "boolean" && typeof v !== "boolean") data[k] = v === true || v === "true" || v === 1 || v === "1";
  }
  // aplica os valores padrão
  if (!partial) for (const [k, c] of Object.entries(esquema.campos)) if (data[k] === undefined && c.padrao !== undefined) data[k] = c.padrao;
}

// ---------- cliente ----------
function entityClient(name, { user, serviceRole }) {
  if (!esquemas[name]) throw new HttpError(404, `Entidade desconhecida: ${name}`);
  const can = (op, record) => serviceRole || (op === "read" ? podeLer(name, user, record) : podeGravar(user));

  const read = (query, sortOrOpts, lim) => {
    const { sort, limit, skip } = parseArgs(sortOrOpts, lim);
    let rows = store.all(name).filter((r) => can("read", r) && matches(r, query));
    rows = sortRecords(rows, sort || "-created_date");
    if (skip) rows = rows.slice(Number(skip));
    if (limit) rows = rows.slice(0, Number(limit));
    return rows;
  };

  return {
    async list(sort, limit) {
      return read({}, sort, limit);
    },
    async filter(query, sort, limit) {
      return read(query, sort, limit);
    },
    async get(id) {
      const r = store.get(name, id);
      if (!r || !can("read", r)) throw new HttpError(404, `${name} não encontrado(a).`);
      return r;
    },
    async create(data) {
      const d = { ...data };
      validate(name, d);
      if (!can("create", d)) throw new HttpError(403, "Sem permissão para criar este registro.");
      return store.insert(name, d, user?.email || null);
    },
    async bulkCreate(list) {
      const out = [];
      for (const d of list) out.push(await this.create(d));
      return out;
    },
    async update(id, data) {
      const cur = store.get(name, id);
      if (!cur) throw new HttpError(404, `${name} não encontrado(a).`);
      if (!can("update", cur)) throw new HttpError(403, "Sem permissão para alterar este registro.");
      const d = { ...data };
      validate(name, d, { partial: true });
      return store.update(name, id, d);
    },
    async delete(id) {
      const cur = store.get(name, id);
      if (!cur) return { success: true };
      if (!can("delete", cur)) throw new HttpError(403, "Sem permissão para excluir este registro.");
      store.remove(name, id);
      return { success: true };
    },
    async deleteMany(query) {
      const rows = store.all(name).filter((r) => matches(r, query));
      for (const r of rows) await this.delete(r.id);
      return { deleted: rows.length };
    },
  };
}

// Cria o acesso às entidades; com serviceRole: true ignora as regras de acesso (é o que as funções usam, como no Fabric).
export function createEntities(opts) {
  return new Proxy({}, { get: (_, name) => (typeof name === "string" ? entityClient(name, opts) : undefined) });
}
