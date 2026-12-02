// Pessoa vinculada a um local por programa (unifica Resp/Facilitador/Gestor/Líder/RespSgi × UnidadeAreaProcesso)
import { entity, authenticated, uuid, text, set } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class Vinculo {
  @uuid() id!: string;
  @text({ max: 100 }) UnidadeAreaProcessoId!: string;
  @set('SOL', 'GRD', 'SGI') Programa!: 'SOL' | 'GRD' | 'SGI';
  @set('Responsável', 'Facilitador', 'Gestor', 'Líder', 'Responsável SGI') Papel!: 'Responsável' | 'Facilitador' | 'Gestor' | 'Líder' | 'Responsável SGI';
  @text({ max: 100 }) PessoaId!: string;
  @text({ max: 200, optional: true }) Nome?: string;
  @text({ max: 320 }) Email!: string;
  @text({ max: 200, optional: true }) Cargo?: string;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
