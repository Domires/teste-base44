// Pilares do GRD
import { entity, authenticated, uuid, text, int } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class Pilar {
  @uuid() id!: string;
  @text({ max: 400 }) Nome!: string;
  @text({ max: 4000, optional: true }) Descricao?: string;
  @int({ optional: true }) Ordem?: number;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
