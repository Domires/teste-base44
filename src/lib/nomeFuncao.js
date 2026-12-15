// Nome publicado de uma regra (server/functions) como função do Fabric: "admin.salvarCadastro" -> "gestaoSalvarCadastro".
// No Fabric, funções cujo nome começa com "admin" falham na chamada com "WorkloadException/NotFound" (a plataforma
// nem despacha a chamada); por isso o grupo "admin" é publicado como "gestao". Só letras e números, em camelCase.
// Usado no registro das funções (rayfin/functions/scripts/gerar.mjs), na chamada pelo navegador
// (src/api/fabricClient.js) e no Log (server/lib/log.js), para o mesmo nome aparecer em todo lugar.
export const nomeFabric = (nome = "") => String(nome).replace(/^admin\./, "gestao.").replace(/\.(\w)/g, (_, c) => c.toUpperCase());
