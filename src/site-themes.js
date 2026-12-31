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
  {id:'artdeco',label:'Art Déco',description:'Leques dourados e verde profundo',image:'artdeco',light:true,accent:'#c6a46d',background:'#16332f',text:'#f8ebd4',font:'display',layout:'center'},
  {id:'azulejo',label:'Azulejo',description:'Ornamentos azuis de inspiração portuguesa',image:'azulejo',light:true,accent:'#356a94',background:'#f3f0e5',text:'#244968',font:'garamond',layout:'center'},
  {id:'celestial',label:'Celestial',description:'Constelações em azul-noturno',image:'celestial',light:true,accent:'#d6b67c',background:'#10162b',text:'#f4e5c6',font:'vibes',layout:'center'},
  {id:'lavanda',label:'Lavanda',description:'Ramos botânicos delicados',image:'lavanda',light:true,accent:'#87759d',background:'#f5f0e7',text:'#493c50',font:'danca',layout:'center'},
  {id:'soleil',label:'Soleil',description:'Sol e linhas em tons de argila',image:'soleil',light:true,accent:'#a95848',background:'#f6dbc6',text:'#623c31',font:'josefin',layout:'center'},
  {id:'renda',label:'Renda',description:'Moldura de renda em papel marfim',image:'renda',light:true,accent:'#9b8059',background:'#f8f4e9',text:'#534432',font:'abril',layout:'center'},
];
export const siteFonts=[
  ['editorial','Editorial'],['classica','Clássica'],['moderna','Moderna'],['romantica','Romântica'],
  ['serifada','Serifada delicada'],['contemporanea','Contemporânea'],['display','Display'],
  ['vibes','Great Vibes · caligrafia'],['danca','Dancing Script · manuscrita'],['abril','Abril Fatface · marcante'],
  ['josefin','Josefin Sans · geométrica'],['pacifico','Pacifico · cursiva'],['caveat','Caveat · escrita à mão'],
  ['garamond','EB Garamond · clássica'],['raleway','Raleway · leve'],
];
export const siteFontFamilies=Object.fromEntries(siteFonts.map(([id])=>
  [id,'"Laco '+id+'",'+(['moderna','contemporanea','josefin','raleway'].includes(id)?'Arial,sans-serif':
    ['vibes','danca','pacifico','caveat'].includes(id)?'cursive':'Georgia,serif')]));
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
  dressCode:'Traje',travel:'Hospedagem e transporte',gifts:'Lista de presentes',messages:'Recados',faq:'Perguntas frequentes',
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
