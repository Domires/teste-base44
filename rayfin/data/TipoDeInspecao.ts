// Tipos de inspeção/avaliação por programa
import { entity, authenticated, uuid, text, set } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class TipoDeInspecao {
  @uuid() id!: string;
  @text({ max: 200 }) Tipo!: string;
  @text({ max: 1000, optional: true }) Descricao?: string;
  @set('SOL', 'GRD', 'SGI') Programa!: 'SOL' | 'GRD' | 'SGI';
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
