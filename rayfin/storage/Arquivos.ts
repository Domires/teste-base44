// Pasta de arquivos do app no Storage do Fabric (OneLake): fotos de evidência, assinaturas e anexos do SGI.
// Substitui o UploadFile do Base44 / a pasta server/data/uploads do servidor local.
// O banco guarda a referência "fabric://arquivos/<caminho>" (ver src/lib/arquivos.js).
import { blob, mb, role, StorageObject } from '@microsoft/rayfin-core';

@blob({
  name: 'arquivos',
  // Evidências do SGI aceitam qualquer tipo de arquivo (até 25 MB); SOL/GRD/Plano de Ação só imagens (validado na tela).
  maxSize: mb(25),
  onConflict: 'error',
})
// Qualquer usuário logado envia e abre arquivos (as telas que mostram os arquivos já são protegidas pelas funções).
// Sem 'update'/'delete': um arquivo enviado não é sobrescrito nem apagado pelo navegador.
@role('authenticated', ['create', 'read'])
export class Arquivos extends StorageObject {}
