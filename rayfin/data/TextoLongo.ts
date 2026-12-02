// Continuação de textos com mais de 4000 caracteres (corpo HTML dos e-mails, descritivo do plano de ação), em blocos de até 4000
import { entity, authenticated, uuid, text, int } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (created_by = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.created_by),
})
export class TextoLongo {
  @uuid() id!: string;
  @text({ max: 100 }) Entidade!: string;
  @text({ max: 100 }) RegistroId!: string;
  @text({ max: 100 }) Campo!: string;
  @int() Parte!: number;
  @text({ max: 4000 }) Texto!: string;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
