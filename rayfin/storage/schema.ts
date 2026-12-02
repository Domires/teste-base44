// Pastas do Storage do Fabric App. A lista `schema` é a que o `rayfin up` aplica.
import { Arquivos } from './Arquivos.js';

export type AppStorageSchema = {
  arquivos: Arquivos;
};

export const schema = [Arquivos];
