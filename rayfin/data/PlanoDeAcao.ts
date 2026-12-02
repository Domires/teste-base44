// Plano de ação de um item não conforme (dbo.PlanoDeAcao + dbo.PlanoDeAcaoFoto). Fotos = JSON com as referências dos arquivos; descritivo longo continua em TextoLongo
import { entity, authenticated, uuid, text, set } from '@microsoft/rayfin-core';

@entity()
// Leitura direta (GraphQL) só das linhas do próprio usuário (ResponsavelEmail = e-mail de quem está logado).
// Gravação: somente pelas funções do servidor (rayfin/functions), que validam o perfil.
@authenticated('read', {
  policy: (claims, item) => claims.email.eq(item.ResponsavelEmail),
})
export class PlanoDeAcao {
  @uuid() id!: string;
  @text({ max: 100 }) InspecaoId!: string;
  @text({ max: 100 }) ItemRef!: string;
  @set('SOL', 'GRD', 'SGI') TipoDeFormulario!: 'SOL' | 'GRD' | 'SGI';
  @text({ max: 4000, optional: true }) Acao?: string;
  @text({ max: 10, optional: true }) Data?: string; // AAAA-MM-DD
  @set('Em andamento', 'Finalizado') Status!: 'Em andamento' | 'Finalizado';
  @text({ max: 200, optional: true }) Responsavel?: string;
  @text({ max: 320, optional: true }) ResponsavelEmail?: string;
  @text({ max: 200, optional: true }) RespExec?: string;
  @text({ max: 200, optional: true }) AreaResponsavel?: string;
  @text({ max: 100, optional: true }) OrdemDeServico?: string;
  @text({ max: 4000, optional: true }) Fotos?: string; // JSON (lista de referências de arquivos)
  @text({ optional: true, max: 40 }) created_date?: string; // data-hora ISO 8601 (preenchido pelas funções)
  @text({ optional: true, max: 40 }) updated_date?: string;
  @text({ optional: true, max: 320 }) created_by?: string; // e-mail de quem criou
}
