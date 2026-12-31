export const siteThemes=[
  {id:'jardim',label:'Jardim',description:'Romântico e natural',image:'jardim',accent:'#6e805b',background:'#f6f3e9',text:'#293a2e',font:'editorial',layout:'left'},
  {id:'classico',label:'Villa clássica',description:'Arquitetura e luz dourada',image:'villa',accent:'#967343',background:'#f9f3e8',text:'#382b22',font:'classica',layout:'center'},
  {id:'praia',label:'Brisa do mar',description:'Leve e luminoso',image:'brisa',accent:'#477d85',background:'#edf5f2',text:'#24434b',font:'editorial',layout:'left'},
  {id:'noite',label:'Noite à luz de velas',description:'Intenso e elegante',image:'noite',accent:'#d0a86e',background:'#28232b',text:'#f9f0df',font:'classica',layout:'center'},
  {id:'aquarela',label:'Aquarela',description:'Papel e flores delicadas',image:'aquarela',light:true,accent:'#a26b70',background:'#faf0e9',text:'#533b3c',font:'romantica',layout:'center'},
  {id:'campo',label:'Campo ao pôr do sol',description:'Quente e acolhedor',image:'campo',accent:'#a36548',background:'#f8eee1',text:'#50382d',font:'romantica',layout:'left'},
  {id:'minimalista',label:'Minimalista',description:'Linhas limpas e modernas',accent:'#525a60',background:'#f4f3ef',text:'#272c30',font:'moderna',layout:'center'},
  {id:'terracota',label:'Terracota',description:'Tons de argila e papel',accent:'#a35e45',background:'#faeee4',text:'#533428',font:'romantica',layout:'center'},
  {id:'editorial',label:'Editorial',description:'Tipografia de revista',accent:'#76634c',background:'#f3eee5',text:'#302c26',font:'classica',layout:'split'},
];
export const siteFonts=[
  ['editorial','Editorial'],['classica','Clássica'],['moderna','Moderna'],['romantica','Romântica'],
  ['serifada','Serifada delicada'],['contemporanea','Contemporânea'],['display','Display'],
];
export const siteFontFamilies=Object.fromEntries(siteFonts.map(([id])=>
  [id,'"Laco '+id+'",'+(['moderna','contemporanea'].includes(id)?'Arial,sans-serif':'Georgia,serif')]));
export const themeFor=id=>siteThemes.find(t=>t.id===id)||siteThemes[0];
export const themeImage=(id,thumb=false)=>{
  const image=themeFor(id).image;
  return image?'/site-themes/'+image+(thumb?'-thumb':'')+'.webp':'';
};
export const applyTheme=(site,id)=>{
  const theme=siteThemes.find(t=>t.id===id);
  return theme?{...site,theme:id,accentColor:theme.accent,backgroundColor:theme.background,textColor:theme.text,
    font:theme.font,heroLayout:theme.layout,coverStyle:'theme'}:site;
};
export const sectionLabels={
  welcome:'Boas-vindas',story:'Nossa história',countdown:'Contagem regressiva',events:'O evento',gallery:'Galeria',
  dressCode:'Traje',travel:'Hospedagem e transporte',gifts:'Lista de presentes',faq:'Perguntas frequentes',
  sections:'Seções personalizadas',rsvp:'Confirmação de presença',
};
export const defaultSectionOrder=Object.keys(sectionLabels);
export function invitationToken(value){
  const input=String(value||'').trim();
  if(/^[a-f0-9]{48}$/i.test(input))return input;
  try{
    const url=new URL(input),token=url.searchParams.get('convite')||url.pathname.match(/\/rsvp\/([a-f0-9]{48})\/?$/i)?.[1];
    return /^[a-f0-9]{48}$/i.test(token||'')?token:'';
  }catch{return ''}
}
