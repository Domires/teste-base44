// Questões de auditoria SGI
import { entity, authenticated, uuid, text, int, boolean } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class ItemSgi {
  @uuid() id!: string;
  @int({ optional: true }) Ordem?: number;
  @text({ max: 1000, optional: true }) Area?: string;
  @text({ max: 2000 }) Questao!: string;
  @text({ max: 2000, optional: true }) Procedimento?: string; // há procedimento com mais de 1000 caracteres na carga de PRD
  @text({ max: 400, optional: true }) ISO9001?: string;
  @text({ max: 400, optional: true }) ISO14001?: string;
  @text({ max: 400, optional: true }) ISO45001?: string;
  @text({ max: 400, optional: true }) LOTOTO?: string;
  @text({ max: 400, optional: true }) PROCESSO?: string;
  @text({ max: 400, optional: true }) CAPA?: string;
  @boolean({ optional: true, default: true }) Ativo?: boolean;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
