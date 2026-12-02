import { useState } from "react";
import { Outlet, createFileRoute } from "@tanstack/react-router";
import { LogIn } from "lucide-react";
import { base44 } from "@/api/base44Client";
import AppShell from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Carregando, Erro } from "@/components/Estados";
import { useAuth } from "@/lib/AuthContext";

// Layout das páginas que dependem do usuário logado (mesmo padrão do template Base44).
// Não há tela de login: no Base44 o usuário chega autenticado pela plataforma (SSO).
// Ao portar, adicione aqui `ssr: false, beforeLoad: requireSignedIn, errorComponent: AuthGateError` do template.
export const Route = createFileRoute("/_authed")({
  component: AuthedLayout,
});

function AuthedLayout() {
  const { isAuthenticated, isLoadingAuth, authError, refresh } = useAuth();
  if (isLoadingAuth) return <Carregando tela />;
  if (!isAuthenticated && authError?.data?.precisaEntrar) return <EntrarFabric onEntrou={refresh} />;
  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md p-8">
        <Erro erro={authError || { message: "Não foi possível identificar o usuário logado." }} onRetry={refresh} />
      </div>
    );
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

// Somente no Fabric App fora do portal (dentro do portal o login é automático): o login abre uma aba do
// portal do Fabric, por isso precisa partir de um clique.
function EntrarFabric({ onEntrou }) {
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState(null);
  async function entrar() {
    setEntrando(true);
    setErro(null);
    try {
      await base44.auth.login();
      await onEntrou();
    } catch (e) {
      setErro(e?.message || String(e));
    } finally {
      setEntrando(false);
    }
  }
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col items-center justify-center gap-4 p-8 text-center">
      <img src="/logo-icl.png" alt="ICL" className="h-10 w-auto" />
      <h1 className="text-lg font-semibold">Programa SOL, GRD &amp; SGI</h1>
      <p className="text-sm text-muted-foreground">Entre com sua conta do Microsoft Fabric para usar o app.</p>
      <Button onClick={entrar} disabled={entrando} className="w-full">
        <LogIn className="mr-2 h-4 w-4" />
        {entrando ? "Aguardando o login…" : "Entrar com o Fabric"}
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </div>
  );
}
