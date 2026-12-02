import { useEffect, useState } from "react";
import { urlDoArquivo } from "@/api/base44Client";

// Endereço exibível de um arquivo enviado. No ambiente local e no Base44 a referência já é a URL do arquivo;
// no Fabric App é "fabric://arquivos/..." e o arquivo é baixado do Storage do app (com o login do usuário).
export function useUrlArquivo(ref) {
  const direto = !String(ref || "").startsWith("fabric://");
  const [url, setUrl] = useState(direto ? ref : null);
  useEffect(() => {
    if (direto) return setUrl(ref);
    let vivo = true;
    setUrl(null);
    urlDoArquivo(ref).then((u) => vivo && setUrl(u), () => vivo && setUrl(null));
    return () => {
      vivo = false;
    };
  }, [ref, direto]);
  return url;
}

// <img> de um arquivo enviado (foto, assinatura). Enquanto baixa, mostra um fundo neutro.
export function ImagemArquivo({ src, alt, className, ...rest }) {
  const url = useUrlArquivo(src);
  if (!url) return <div role="img" aria-label={alt} className={`${className || ""} animate-pulse bg-muted`} />;
  return <img src={url} alt={alt} className={className} {...rest} />;
}

// Link de download de um arquivo enviado.
export function LinkArquivo({ href, children, ...rest }) {
  const url = useUrlArquivo(href);
  return (
    <a href={url || undefined} aria-busy={!url} {...rest}>
      {children}
    </a>
  );
}
