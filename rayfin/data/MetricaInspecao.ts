// GRD: % de atendimento por pilar de uma inspeção (antes: Inspecao.Metricas[] / dbo.MetricasGrd)
import { entity, authenticated, uuid, text, int, decimal } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (created_by = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.created_by),
})
export class MetricaInspecao {
  @uuid() id!: string;
  @text({ max: 100 }) InspecaoId!: string;
  @int() Posicao!: number;
  @text({ max: 400, optional: true }) Pilar?: string;
  @text({ max: 4000, optional: true }) Descricao?: string;
  @int({ optional: true }) Conforme?: number;
  @int({ optional: true }) NaoConforme?: number;
  @decimal({ precision: 9, scale: 2, optional: true }) Atendimento?: number;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
