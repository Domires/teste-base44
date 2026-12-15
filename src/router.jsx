import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { NotFound, RouteError } from "@/components/Estados";

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: (n, e) => n < 1 && !(e?.status >= 400 && e?.status < 500), // 4xx (sem acesso, validação) não adianta repetir
      refetchOnWindowFocus: false, staleTime: 15_000 } },
  });
  // Cadastros mudam pouco: ficam 10 min no navegador sem chamar a função de novo a cada tela.
  // Quem grava um cadastro invalida essas chaves (cadastros.$entidade.jsx, pilares.jsx), então o admin vê na hora.
  const DEZ_MIN = 10 * 60_000;
  queryClient.setQueryDefaults(["cad"], { staleTime: DEZ_MIN });
  queryClient.setQueryDefaults(["inspecao", "selecao"], { staleTime: DEZ_MIN });
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
    scrollRestoration: true,
  });
}
