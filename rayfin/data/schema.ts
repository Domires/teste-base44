// Registro das entidades do banco do Fabric App. Uma entidade fora desta lista não existe para o Rayfin.
import { Unidade } from './Unidade.js';
import { Area } from './Area.js';
import { Processo } from './Processo.js';
import { UnidadeAreaProcesso } from './UnidadeAreaProcesso.js';
import { TipoDeInspecao } from './TipoDeInspecao.js';
import { Agendamento } from './Agendamento.js';
import { Pilar } from './Pilar.js';
import { ItemSol } from './ItemSol.js';
import { ItemGrd } from './ItemGrd.js';
import { ItemSgi } from './ItemSgi.js';
import { Inspetor } from './Inspetor.js';
import { Auditor } from './Auditor.js';
import { Responsavel } from './Responsavel.js';
import { ResponsavelSgi } from './ResponsavelSgi.js';
import { Facilitador } from './Facilitador.js';
import { Gestor } from './Gestor.js';
import { Lider } from './Lider.js';
import { Vinculo } from './Vinculo.js';
import { Inspecao } from './Inspecao.js';
import { ItemInspecao } from './ItemInspecao.js';
import { MetricaInspecao } from './MetricaInspecao.js';
import { PlanoDeAcao } from './PlanoDeAcao.js';
import { LogAuditoria } from './LogAuditoria.js';
import { ConfiguracaoEmail } from './ConfiguracaoEmail.js';
import { Usuario } from './Usuario.js';
import { TextoLongo } from './TextoLongo.js';

export type AppSchema = {
  Unidade: Unidade;
  Area: Area;
  Processo: Processo;
  UnidadeAreaProcesso: UnidadeAreaProcesso;
  TipoDeInspecao: TipoDeInspecao;
  Agendamento: Agendamento;
  Pilar: Pilar;
  ItemSol: ItemSol;
  ItemGrd: ItemGrd;
  ItemSgi: ItemSgi;
  Inspetor: Inspetor;
  Auditor: Auditor;
  Responsavel: Responsavel;
  ResponsavelSgi: ResponsavelSgi;
  Facilitador: Facilitador;
  Gestor: Gestor;
  Lider: Lider;
  Vinculo: Vinculo;
  Inspecao: Inspecao;
  ItemInspecao: ItemInspecao;
  MetricaInspecao: MetricaInspecao;
  PlanoDeAcao: PlanoDeAcao;
  LogAuditoria: LogAuditoria;
  ConfiguracaoEmail: ConfiguracaoEmail;
  Usuario: Usuario;
  TextoLongo: TextoLongo;
};

export const schema = [
  Unidade,
  Area,
  Processo,
  UnidadeAreaProcesso,
  TipoDeInspecao,
  Agendamento,
  Pilar,
  ItemSol,
  ItemGrd,
  ItemSgi,
  Inspetor,
  Auditor,
  Responsavel,
  ResponsavelSgi,
  Facilitador,
  Gestor,
  Lider,
  Vinculo,
  Inspecao,
  ItemInspecao,
  MetricaInspecao,
  PlanoDeAcao,
  LogAuditoria,
  ConfiguracaoEmail,
  Usuario,
  TextoLongo,
];
