// Usuários do app e perfil (admin = Administrador; user = acesso definido pelos cadastros e vínculos). Nas regras (server/functions) é a entidade "User"
import { entity, authenticated, uuid, text, set } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (email = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.email),
})
export class Usuario {
  @uuid() id!: string;
  @text({ max: 320 }) email!: string;
  @text({ max: 200, optional: true }) full_name?: string;
  @set('admin', 'user') role!: 'admin' | 'user';
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
