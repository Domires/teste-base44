import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Copy, Mail } from "lucide-react";
import { toast } from "sonner";
import { base44, VERSAO_SITE } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, Secao } from "@/components/comum";

// Admin › Diagnóstico (só no Fabric App). Testa as funções do app em duas frentes e mostra o resultado bruto:
//  1) função "diagnostico": roda DENTRO do Fabric algumas regras de leitura e devolve o erro real de cada uma;
//  2) chamadas diretas do navegador às mesmas funções, com todos os detalhes do erro devolvido pelo Fabric.
// Se as regras funcionam em (1) e falham em (2), o problema está na chamada da função pelo Fabric, não na regra.
export const Route = createFileRoute("/_authed/admin/diagnostico")({
  component: Diagnostico,
});

// [função, dados]: a listagem de inspeções exige mês e ano (usa o mês atual)
const DIRETAS = [
  ["contexto"], ["admin.indicadores"], ["admin.listarUsuarios"],
  ["admin.listarInspecoes", { ano: new Date().getFullYear(), mes: new Date().getMonth() + 1 }],
];

async function testar(nome, dados) {
  const inicio = Date.now();
  try {
    const { data } = await base44.functions.invoke(nome, dados ?? {});
    return { funcao: nome, ok: true, ms: Date.now() - inicio, resposta: data };
  } catch (e) {
    return { funcao: nome, ok: false, ms: Date.now() - inicio, status: e?.status, mensagem: e?.message, detalhes: e?.data };
  }
}

function Diagnostico() {
  const [resultado, setResultado] = useState(null);
  const [rodando, setRodando] = useState(false);

  async function rodar() {
    setRodando(true);
    try {
      const interno = await testar("diagnostico");
      const diretas = [];
      for (const [n, dados] of DIRETAS) {
        const r = await testar(n, dados);
        // a resposta completa não interessa aqui, só se veio
        if (r.ok) r.resposta = `ok (${JSON.stringify(r.resposta ?? null).length} bytes)`;
        diretas.push(r);
      }
      setResultado({
        quando: new Date().toISOString(),
        versaoSite: VERSAO_SITE,
        navegador: navigator.userAgent,
        "1_funcaoDiagnostico": interno,
        "2_chamadasDiretas": diretas,
      });
    } finally {
      setRodando(false);
    }
  }

  const texto = resultado ? JSON.stringify(resultado, null, 2) : "";

  // Teste de e-mail pelo Microsoft Graph (função emailTesteGraph): manda um e-mail para o próprio admin logado
  const [remetente, setRemetente] = useState("");
  const [graph, setGraph] = useState(null);
  const [testandoGraph, setTestandoGraph] = useState(false);
  async function testarGraph() {
    setTestandoGraph(true);
    try {
      setGraph({ quando: new Date().toISOString(), ...(await testar("emailTesteGraph", { remetente: remetente.trim() })) });
    } finally {
      setTestandoGraph(false);
    }
  }
  const textoGraph = graph ? JSON.stringify(graph, null, 2) : "";
  return (
    <div className="space-y-4">
      <PageHeader titulo="Diagnóstico" subtitulo="Testa as funções do app no Fabric e mostra o erro completo de cada uma" />
      <Secao titulo="Versão do site publicado">
        <code className="text-sm">{VERSAO_SITE}</code>
      </Secao>
      <div className="flex gap-2">
        <Button onClick={rodar} disabled={rodando}>
          <Activity className="mr-2 h-4 w-4" />
          {rodando ? "Testando…" : "Rodar diagnóstico"}
        </Button>
        {resultado && (
          <Button variant="outline" onClick={() => navigator.clipboard.writeText(texto).then(() => toast.success("Resultado copiado."))}>
            <Copy className="mr-2 h-4 w-4" />
            Copiar resultado
          </Button>
        )}
      </div>
      {resultado && <pre className="max-h-[70vh] overflow-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed">{texto}</pre>}

      <Secao titulo="Teste de e-mail pelo Microsoft Graph">
        <p className="text-sm text-muted-foreground">
          Pede ao Fabric um token do Microsoft Graph com a identidade do app e tenta enviar um e-mail de teste para você.
          Mostra o tipo do token e as permissões que ele traz (o token em si não aparece). O remetente só é necessário se o
          resultado disser que o token é de aplicativo.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="Remetente (opcional)" value={remetente} onChange={(e) => setRemetente(e.target.value)} />
          <Button onClick={testarGraph} disabled={testandoGraph}>
            <Mail className="mr-2 h-4 w-4" />
            {testandoGraph ? "Testando…" : "Enviar e-mail de teste"}
          </Button>
          {graph && (
            <Button variant="outline" onClick={() => navigator.clipboard.writeText(textoGraph).then(() => toast.success("Resultado copiado."))}>
              <Copy className="mr-2 h-4 w-4" />
              Copiar resultado
            </Button>
          )}
        </div>
        {graph && <pre className="mt-3 max-h-[70vh] overflow-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed">{textoGraph}</pre>}
      </Secao>
    </div>
  );
}
