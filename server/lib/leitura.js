// Leituras econômicas usadas pelas regras (server/functions). No Fabric, a camada de dados
// (rayfin/functions/src/sqlEntidades.ts) faz tudo no SQL: lê só as colunas pedidas, conta e agrupa no banco.
// No banco local e no SDK do Base44 esses métodos não existem: aqui há a alternativa em memória, com o MESMO resultado
// (as regras ficam iguais nos três ambientes).

const so = (r, campos) => {
  const out = { id: r.id };
  for (const k of campos) if (k in r) out[k] = r[k];
  return out;
};

/** Registros do filtro só com os campos pedidos (+ id). Campos de tabela filha (ex.: Checklist) só vêm se pedidos. */
export async function lerCampos(ent, query, campos, sort, limit) {
  if (ent.filtrarCampos) return ent.filtrarCampos(query, campos, sort, limit);
  return (await ent.filter(query, sort, limit)).map((r) => so(r, campos));
}

/** Quantidade de registros do filtro. */
export async function contar(ent, query = {}) {
  if (ent.contar) return ent.contar(query);
  return (await ent.filter(query)).length;
}

/** Agrupa os registros do filtro: [{ ...campos de "por", total, ...soma de cada campo de "somar" }]. */
export async function agrupar(ent, query, por, somar = []) {
  if (ent.agrupar) return ent.agrupar(query, por, somar);
  return agruparEmMemoria(await ent.filter(query), por, somar);
}

/** Grava só os campos informados, sem reler o registro (no Fabric, sem mudar updated_date). */
export async function atualizarColunas(ent, id, dados) {
  if (ent.atualizarColunas) return ent.atualizarColunas(id, dados);
  await ent.update(id, dados);
  return { atualizados: 1 };
}

export function agruparEmMemoria(regs, por, somar = []) {
  const grupos = new Map();
  for (const r of regs) {
    const chave = JSON.stringify(por.map((k) => r[k] ?? null));
    if (!grupos.has(chave)) grupos.set(chave, { ...Object.fromEntries(por.map((k) => [k, r[k] ?? null])), total: 0, ...Object.fromEntries(somar.map((k) => [k, 0])) });
    const g = grupos.get(chave);
    g.total++;
    for (const k of somar) g[k] += Number(r[k]) || 0;
  }
  return [...grupos.values()];
}

/** Intervalo de datas (texto AAAA-MM-DD) de um ano, ou de um mês do ano: { $gte, $lte }. */
export function periodo(ano, mes) {
  if (!ano) return null;
  if (!mes) return { $gte: `${ano}-01-01`, $lte: `${ano}-12-31` };
  const mm = String(mes).padStart(2, "0");
  return { $gte: `${ano}-${mm}-01`, $lte: `${ano}-${mm}-31` };
}
