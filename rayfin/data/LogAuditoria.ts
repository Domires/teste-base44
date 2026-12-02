// Log de atividades (RegistrarAtividade_sp / dbo.LogAuditoria)
import { entity, authenticated, uuid, text, boolean } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (UserEmail = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.UserEmail),
})
export class LogAuditoria {
  @uuid() id!: string;
  @text({ max: 40, optional: true }) Aplicacao?: string;
  @text({ max: 400 }) Acao!: string;
  @text({ max: 1000, optional: true }) Descricao?: string;
  @text({ max: 100, optional: true }) Funcao?: string;
  @text({ max: 4000, optional: true }) Modelo?: string;
  @boolean({ optional: true }) Status?: boolean;
  @text({ max: 40, optional: true }) Data?: string; // data-hora ISO 8601
  @text({ max: 200, optional: true }) UserName?: string;
  @text({ max: 320, optional: true }) UserEmail?: string;
  @text({ max: 40, optional: true }) SistemaOperacional?: string;
  @text({ max: 500, optional: true }) UserAgent?: string;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
