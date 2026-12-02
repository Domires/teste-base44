// Regras de consulta das entidades (mesma semântica do SDK do Base44), sem dependência de ambiente:
//   filter(query, "-campo", limite) com $in, $nin, $ne, $gt, $gte, $lt, $lte, $exists, $regex, $or, $and.
// Usadas pelo banco local (entities.js) e pelo adaptador SQL das funções do Fabric (rayfin/functions/src/sqlEntidades.ts),
// para que um filtro devolva exatamente os mesmos registros nos dois ambientes.

const norm = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);
export const eq = (a, b) => (typeof a === "string" && typeof b === "string" ? norm(a) === norm(b) : a === b);

function matchValue(value, cond) {
  if (cond && typeof cond === "object" && !Array.isArray(cond)) {
    return Object.entries(cond).every(([op, arg]) => {
      switch (op) {
        case "$in": return (arg || []).some((x) => (Array.isArray(value) ? value.some((v) => eq(v, x)) : eq(value, x)));
        case "$nin": return !(arg || []).some((x) => eq(value, x));
        case "$ne": return !eq(value, arg);
        case "$gt": return value != null && value > arg;
        case "$gte": return value != null && value >= arg;
        case "$lt": return value != null && value < arg;
        case "$lte": return value != null && value <= arg;
        case "$exists": return arg ? value != null && value !== "" : value == null || value === "";
        case "$regex": return typeof value === "string" && new RegExp(arg, cond.$options || "i").test(value);
        case "$options": return true;
        default: return false;
      }
    });
  }
  if (Array.isArray(value) && !Array.isArray(cond)) return value.some((v) => eq(v, cond));
  if (cond == null) return value == null || value === "";
  return eq(value, cond);
}

export function matches(record, query = {}) {
  return Object.entries(query || {}).every(([key, cond]) => {
    if (key === "$or") return cond.some((q) => matches(record, q));
    if (key === "$and") return cond.every((q) => matches(record, q));
    return matchValue(record[key], cond);
  });
}

export function sortRecords(rows, sort) {
  if (!sort) return rows;
  const keys = String(sort).split(",").map((k) => k.trim()).filter(Boolean);
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const desc = k.startsWith("-");
      const f = desc ? k.slice(1) : k;
      const va = a[f] ?? "";
      const vb = b[f] ?? "";
      const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "pt-BR", { numeric: true });
      if (c !== 0) return desc ? -c : c;
    }
    return 0;
  });
}

// aceita filter(q, "-campo", 50) e filter(q, { sort, limit, skip })
export function parseArgs(a, b) {
  if (a && typeof a === "object") return { sort: a.sort, limit: a.limit, skip: a.skip };
  return { sort: a, limit: b };
}
