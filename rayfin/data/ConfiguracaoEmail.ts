// Configuração dos e-mails de Plano de Ação (registro único). Corpos com mais de 4000 caracteres continuam em TextoLongo
import { entity, authenticated, uuid, text, boolean } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (created_by = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.created_by),
})
export class ConfiguracaoEmail {
  @uuid() id!: string;
  @boolean({ optional: true, default: false }) ModoTeste?: boolean;
  @text({ max: 4000, optional: true }) DestinatariosTeste?: string;
  @text({ max: 400, optional: true }) AssuntoIndividual?: string;
  @text({ max: 4000, optional: true }) CorpoIndividual?: string;
  @text({ max: 400, optional: true }) AssuntoLote?: string;
  @text({ max: 4000, optional: true }) CorpoLote?: string;
  // URL do gatilho HTTP do fluxo do Power Automate que envia os e-mails (segredo: só as funções leem)
  @text({ max: 2000, optional: true }) EndpointEnvio?: string;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
