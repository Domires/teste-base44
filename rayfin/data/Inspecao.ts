// Inspeção SOL / avaliação GRD / auditoria SGI (os itens ficam em ItemInspecao e as métricas por pilar em MetricaInspecao)
import { entity, authenticated, uuid, text, set, int, decimal, boolean } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (InspetorEmail = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.InspetorEmail),
})
export class Inspecao {
  @uuid() id!: string;
  @set('SOL', 'GRD', 'SGI') TipoDeFormulario!: 'SOL' | 'GRD' | 'SGI';
  @text({ max: 200, optional: true }) TipoDeInspecao?: string;
  @text({ max: 100, optional: true }) TipoDeInspecaoId?: string;
  @text({ max: 10 }) Data!: string; // AAAA-MM-DD
  @text({ max: 100 }) UnidadeAreaProcessoId!: string;
  @text({ max: 200, optional: true }) Unidade?: string;
  @text({ max: 50, optional: true }) UnidadeSigla?: string;
  @text({ max: 200, optional: true }) Area?: string;
  @text({ max: 50, optional: true }) AreaSigla?: string;
  @text({ max: 200, optional: true }) Processo?: string;
  @text({ max: 200, optional: true }) RespAcompanhamento?: string;
  @text({ max: 200, optional: true }) Cargo?: string;
  @text({ max: 200, optional: true }) Inspetor1?: string;
  @text({ max: 200, optional: true }) Inspetor2?: string;
  @text({ max: 200, optional: true }) Avaliador?: string;
  @text({ max: 200, optional: true }) Auditor?: string;
  @text({ max: 2000, optional: true }) EquipeEntrevistada?: string;
  @text({ max: 1000, optional: true }) NormaDisciplina?: string;
  @int({ optional: true }) Ano?: number;
  @text({ max: 4000, optional: true }) Observacao?: string;
  @decimal({ precision: 9, scale: 2, optional: true }) ScoreEmpresa?: number;
  @decimal({ precision: 9, scale: 2, optional: true }) ScoreColaborador?: number;
  @decimal({ precision: 9, scale: 2, optional: true }) ScoreSeguranca?: number;
  @decimal({ precision: 9, scale: 2, optional: true }) ScoreTotal?: number;
  @decimal({ precision: 9, scale: 2, optional: true }) PLR?: number;
  @text({ max: 20, optional: true }) Status?: string;
  @decimal({ precision: 9, scale: 2, optional: true }) Atendimento?: number;
  @text({ max: 500, optional: true }) AssinaturaUrl?: string;
  @boolean({ optional: true, default: false }) EmAberto?: boolean;
  @text({ max: 320, optional: true }) InspetorEmail?: string;
  @text({ max: 40, optional: true }) DataFinalizacao?: string; // data-hora ISO 8601
  @boolean({ optional: true, default: false }) Inativado?: boolean;
  @text({ max: 200, optional: true }) Inativador?: string;
  @text({ max: 10, optional: true }) dtInativacao?: string; // AAAA-MM-DD
  @text({ max: 4000, optional: true }) MotivoInativacao?: string;
  @text({ max: 200, optional: true }) Editor?: string;
  @text({ max: 10, optional: true }) dtEdicao?: string; // AAAA-MM-DD
  @boolean({ optional: true, default: false }) Disparado?: boolean;
  @text({ max: 40, optional: true }) DataDisparo?: string; // data-hora ISO 8601
  // Resumo do Plano de Ação, gravado pelas funções (inspecao.salvarParcial/finalizar e plano.salvar): as listagens e
  // os indicadores leem só estas colunas, sem o checklist (ItemInspecao) e os planos de cada inspeção.
  // Vazio = inspeção gravada antes destes campos; é calculado e gravado na primeira leitura (server/lib/inspecoes.js).
  @int({ optional: true }) QtdNaoConformes?: number;
  @int({ optional: true }) PANaoIniciados?: number;
  @int({ optional: true }) PAEmAndamento?: number;
  @int({ optional: true }) PAFinalizados?: number;
  @boolean({ optional: true }) PAPendente?: boolean;
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
