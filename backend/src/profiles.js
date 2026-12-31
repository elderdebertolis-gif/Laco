export const MODULES = [
  ['settings','Configurações do casamento'], ['tasks','Agenda de tarefas'],
  ['guests','Convidados'], ['finance','Orçamento e fornecedores'], ['tables','Mesas'],
  ['timeline','Roteiro do dia'], ['decisions','Decisões'], ['documents','Documentos'],
  ['site','Site do casamento'],
];

export const PERMISSION_CATALOG = [
  ...MODULES.map(([id,label])=>({id,label,read:`${id}.read`,write:`${id}.write`})),
  {id:'access',label:'Usuários e perfis',manage:'access.manage'},
];
const allRead=MODULES.map(([id])=>`${id}.read`);
const allWrite=MODULES.map(([id])=>`${id}.write`);
const allowed=new Set([...allRead,...allWrite,'access.manage']);
export const DEFAULT_PROFILES = [
  {id:'admin',name:'Administrador',description:'Acesso completo e gestão de contas.',permissions:[...allowed]},
  {id:'organizer',name:'Organizador',description:'Consulta e edita o planejamento.',permissions:[...allRead,...allWrite]},
  {id:'viewer',name:'Visualizador',description:'Consulta o planejamento sem editar.',permissions:allRead},
  {id:'couple',name:'Noivos',description:'Acesso ao planejamento e à gestão de organizadores.',permissions:[...allowed]},
  {id:'staff',name:'Staff / organização',description:'Acesso ao planejamento do casamento.',permissions:[...allRead,...allWrite]},
];

export const ORGANIZER_TYPES = new Set(['couple','staff']);

export function validatePermissions(value){
  if(!Array.isArray(value)||value.some(permission=>!allowed.has(permission)))throw new Error('Selecione permissões válidas.');
  const permissions=new Set(value);
  for(const [id] of MODULES)if(permissions.has(`${id}.write`))permissions.add(`${id}.read`);
  return [...permissions];
}

export const can=(user,permission)=>Boolean(user?.permissions?.includes(permission));
