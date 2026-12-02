import { execSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { TanStackRouterVite } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const API_PORT = process.env.API_PORT || 3001;

// versão do build (commit + data), exibida em Admin › Diagnóstico
let commit = "sem-git";
try {
  commit = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
} catch {
  /* sem git */
}
const VERSAO_APP = `${commit} · ${new Date().toISOString()}`;

// Frontend (React) em Vite. O backend Node.js (server/index.js) responde em /api e /uploads;
// em desenvolvimento o Vite repassa essas chamadas para ele (proxy).
//
// Modo "fabric" (npm run build:fabric / dev:fabric): build para o Microsoft Fabric App (Rayfin, ver FABRIC.md).
// O app passa a falar com o Fabric em vez do servidor Node: "@/api/base44Client" vira src/api/fabricClient.js.
export default defineConfig(({ mode }) => ({
  plugins: [
    // Rotas baseadas em arquivos em src/routes — mesmo padrão de nomes do template base44 (TanStack).
    TanStackRouterVite({ target: "react", autoCodeSplitting: true, routesDirectory: "src/routes", generatedRouteTree: "src/routeTree.gen.ts" }),
    react(),
  ],
  define: { __VERSAO_APP__: JSON.stringify(VERSAO_APP) },
  resolve: {
    alias: [
      ...(mode === "fabric" ? [{ find: /^@\/api\/base44Client$/, replacement: fileURLToPath(new URL("./src/api/fabricClient.js", import.meta.url)) }] : []),
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
    ],
  },
  server: {
    port: 5173,
    proxy: {
      "/api": `http://localhost:${API_PORT}`,
      "/uploads": `http://localhost:${API_PORT}`,
    },
  },
  // o SDK do Fabric usa decorators/recursos ES2022
  build: { outDir: "dist", target: mode === "fabric" ? "es2022" : undefined },
}));
