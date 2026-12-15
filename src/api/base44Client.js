// Cliente do navegador no ambiente LOCAL, apontando para o servidor Node.js (server/index.js). O nome "base44" é
// histórico (o projeto começou no formato Base44). No build do Fabric (vite --mode fabric) este arquivo é trocado por
// src/api/fabricClient.js, com a mesma interface: base44.auth.*, base44.entities.<Entidade>.*,
// base44.functions.invoke e base44.integrations.Core.UploadFile.

// SOMENTE LOCAL: simula "quem está logado". No Fabric o usuário entra com a conta Microsoft (Entra ID);
// não existe tela de login no app. O seletor "Usuário de teste" (AppShell) grava o e-mail aqui.
const DEV_USER_KEY = "sol_grd_sgi_dev_user";
export const devUser = {
  get() {
    try {
      return localStorage.getItem(DEV_USER_KEY);
    } catch {
      return null;
    }
  },
  set(email) {
    try {
      if (email) localStorage.setItem(DEV_USER_KEY, email);
      else localStorage.removeItem(DEV_USER_KEY);
    } catch {
      /* armazenamento indisponível */
    }
  },
};

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(method, url, body) {
  const dev = devUser.get();
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(dev ? { "X-Dev-User": dev } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Sem conexão com o servidor. Verifique sua internet e tente novamente.");
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.message || `Erro ${res.status}`, data);
  }
  return data;
}

function entity(name) {
  const base = `/api/entities/${name}`;
  const qs = (q, sort, limit) => {
    const p = new URLSearchParams();
    if (q && Object.keys(q).length) p.set("q", JSON.stringify(q));
    if (sort) p.set("sort", sort);
    if (limit) p.set("limit", String(limit));
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  const args = (a, b) => (a && typeof a === "object" ? [a.sort, a.limit] : [a, b]);
  return {
    list: (sort, limit) => request("GET", base + qs({}, ...args(sort, limit))),
    filter: (query, sort, limit) => request("GET", base + qs(query, ...args(sort, limit))),
    get: (id) => request("GET", `${base}/${encodeURIComponent(id)}`),
    create: (data) => request("POST", base, data),
    bulkCreate: (list) => request("POST", base, list),
    update: (id, data) => request("PUT", `${base}/${encodeURIComponent(id)}`, data),
    delete: (id) => request("DELETE", `${base}/${encodeURIComponent(id)}`),
  };
}

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });


// Endereço exibível de um arquivo enviado (no Fabric o arquivo é baixado do Storage; aqui já é a URL).
export const urlDoArquivo = (ref) => Promise.resolve(ref);

export const base44 = {
  // Ambiente local (não existe no SDK): habilita o seletor "Usuário de teste".
  isLocal: true,
  auth: {
    me: () => request("GET", "/api/auth/me"),
    updateMe: (data) => request("PUT", "/api/auth/me", data),
    // No Base44 encerra a sessão da plataforma; localmente apenas recarrega a página.
    logout() {
      if (typeof window !== "undefined") window.location.href = "/";
    },
  },
  entities: new Proxy({}, { get: (_, name) => (typeof name === "string" ? entity(name) : undefined) }),
  functions: {
    // Mesmo formato do SDK: retorna { data }
    invoke: (name, payload) => request("POST", `/api/functions/${encodeURIComponent(name)}`, payload ?? {}),
  },
  integrations: {
    Core: {
      // Aceita { file } (File/Blob) ou { dataUrl }. Retorna { file_url }.
      async UploadFile({ file, dataUrl, fileName }) {
        const url = dataUrl || (await fileToDataUrl(file));
        return request("POST", "/api/integrations/Core/UploadFile", { dataUrl: url, fileName: fileName || file?.name });
      },
    },
  },
};
