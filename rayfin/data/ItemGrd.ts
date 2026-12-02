// Requisitos do GRD
import { entity, authenticated, uuid, text, int, boolean } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class ItemGrd {
  @uuid() id!: string;
  @int({ optional: true }) Ordem?: number;
  @text({ max: 2000 }) Requisito!: string;
  @text({ max: 50, optional: true }) NmrRequisito?: string;
  @text({ max: 50, optional: true }) NmrSubRequisito?: string;
  @text({ max: 100 }) PilarId!: string;
  @boolean({ optional: true, default: true }) Ativo?: boolean;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
