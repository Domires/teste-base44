// Períodos de inspeção e de plano de ação por tipo e ano
import { entity, authenticated, uuid, text, int } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) por qualquer usuário logado — cadastro de consulta, como no app original.
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read')
export class Agendamento {
  @uuid() id!: string;
  @text({ max: 100 }) TipoDeInspecaoId!: string;
  @int() Ano!: number;
  @text({ max: 10 }) InspecaoDtInicial!: string; // AAAA-MM-DD
  @text({ max: 10 }) InspecaoDtFinal!: string; // AAAA-MM-DD
  @text({ max: 10, optional: true }) PaDtInicial?: string; // AAAA-MM-DD
  @text({ max: 10, optional: true }) PaDtFinal?: string; // AAAA-MM-DD
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
