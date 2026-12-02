// Item do checklist de uma inspeção (antes: Inspecao.Checklist[] / dbo.Checklist + dbo.Evidencia). ItemId = id do item de origem; Fotos = JSON com as referências dos arquivos
import { entity, authenticated, uuid, text, int } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (created_by = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.created_by),
})
export class ItemInspecao {
  @uuid() id!: string;
  @text({ max: 100 }) InspecaoId!: string;
  @int() Posicao!: number;
  @int({ optional: true }) indice?: number;
  @text({ max: 100, optional: true }) ItemId?: string;
  @text({ max: 2000, optional: true }) Requisito?: string;
  @text({ max: 2000, optional: true }) Questao?: string;
  @text({ max: 20, optional: true }) Categoria?: string;
  @text({ max: 200, optional: true }) Subcategoria?: string;
  @text({ max: 50, optional: true }) NmrRequisito?: string;
  @text({ max: 50, optional: true }) NmrSubRequisito?: string;
  @text({ max: 100, optional: true }) PilarId?: string;
  @text({ max: 400, optional: true }) PilarNome?: string;
  @text({ max: 4000, optional: true }) PilarDescricao?: string;
  @text({ max: 1000, optional: true }) Procedimento?: string;
  @text({ max: 400, optional: true }) ISO9001?: string;
  @text({ max: 400, optional: true }) ISO14001?: string;
  @text({ max: 400, optional: true }) ISO45001?: string;
  @text({ max: 400, optional: true }) LOTOTO?: string;
  @text({ max: 400, optional: true }) PROCESSO?: string;
  @text({ max: 400, optional: true }) CAPA?: string;
  @text({ max: 60, optional: true }) Resposta?: string;
  @text({ max: 4000, optional: true }) ItemObservacao?: string;
  @text({ max: 4000, optional: true }) DescricaoApontamento?: string;
  @text({ max: 4000, optional: true }) ReferenciaNormativa?: string;
  @text({ max: 4000, optional: true }) EvidenciasObjetivas?: string;
  @text({ max: 4000, optional: true }) SugestaoDeAdequacao?: string;
  @text({ max: 4000, optional: true }) Fotos?: string; // JSON (lista de referências de arquivos)
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
