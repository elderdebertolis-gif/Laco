import { Router, raw } from 'express';
import { randomUUID } from 'node:crypto';
import { compressSiteImage, MAX_SITE_IMAGE_BYTES } from './site-image.js';

const fail=(status,message)=>Object.assign(new Error(message),{httpStatus:status});
const handle=fn=>async(req,res,next)=>{
  try{await fn(req,res)}catch(error){
    if(error.httpStatus)return res.status(error.httpStatus).json({error:error.message});
    if(error.code==='23505')return res.status(409).json({error:'Este endereço já está em uso. Escolha outro.'});
    next(error);
  }
};
const text=(value,max=500)=>String(value??'').trim().slice(0,max);
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const validSlug=value=>typeof value==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)&&value.length>=3&&value.length<=80;
const slugify=value=>text(value,100).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60).replace(/-$/,'');
const hex=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value:fallback;
const pixText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim();
const safeUrl=value=>{
  try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}
};
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&!Number.isNaN(Date.parse(value));
const themes=['jardim','classico','praia','minimalista','terracota','noite','aquarela','campo','editorial','artdeco','azulejo','celestial','lavanda','soleil','renda'];
const fonts=['editorial','classica','moderna','romantica','serifada','contemporanea','display','vibes','danca','abril','josefin','pacifico','caveat','garamond','raleway'];
const sectionOrder=['welcome','story','countdown','events','gallery','dressCode','travel','gifts','messages','faq','sections','rsvp'];
export function defaultSite(workspace){
  const names=[workspace.firstName,workspace.secondName].filter(Boolean).map(n=>text(n,100).split(/\s+/)[0]);
  const spaceName=text(workspace.spaceName,120).replace(/^casamento(?:\s+(?:de|do|da))?\s+/i,'');
  const fallback=spaceName.split(/\s+e\s+/i);
  const title=names.length?names.join(' e '):fallback.length===2?fallback.map(n=>n.split(/\s+/)[0]).join(' e '):spaceName||'Nosso casamento';
  const base=slugify(title)||'casamento';
  return {
    slug:base+'-'+String(workspace.tenantId).slice(0,8),names:title,date:workspace.weddingDate||'',
    useWorkspaceNames:true,useWorkspaceDate:true,theme:'jardim',font:'editorial',bodyFont:'moderna',heroLayout:'left',
    accentColor:'#6e805b',backgroundColor:'#f6f3e9',textColor:'#293a2e',
    coverStyle:'theme',coverId:'',coverPosition:'center',coverAlign:'center',coverOpacity:35,coverSlideshow:false,galleryAutoplay:false,gallery:[],photoCaptions:{},sections:[],sectionOrder,
    welcome:'Criamos este espaço para compartilhar com vocês os detalhes do nosso casamento.',
    story:'',storyImageId:'',events:[],dressCode:'',travel:'',giftsUrl:'',gifts:[],
    pix:{enabled:false,key:'',recipient:'',city:''},showMessages:false,faq:[],showCountdown:true,showRsvp:true,
  };
}
export function normalizeSite(input,{publishing=false}={}){
  if(!input||!validSlug(input.slug))throw fail(400,'Use um endereço de 3 a 80 letras minúsculas, números e hífens.');
  const gallery=Array.isArray(input.gallery)?[...new Set(input.gallery.filter(uuid))].slice(0,24):[];
  const events=(Array.isArray(input.events)?input.events:[]).slice(0,12).map(e=>({
    title:text(e?.title,100),date:validDate(e?.date)?e.date:'',time:/^([01]\d|2[0-3]):[0-5]\d$/.test(e?.time||'')?e.time:'',
    venue:text(e?.venue,160),address:text(e?.address,250),mapUrl:safeUrl(e?.mapUrl),
  })).filter(e=>publishing?e.title:Object.values(e).some(Boolean));
  const faq=(Array.isArray(input.faq)?input.faq:[]).slice(0,12).map(f=>({
    question:text(f?.question,160),answer:text(f?.answer,1500),
  })).filter(f=>publishing?f.question&&f.answer:f.question||f.answer);
  const sections=(Array.isArray(input.sections)?input.sections:[]).slice(0,8).map(s=>({
    title:text(s?.title,100),body:text(s?.body,4000),
  })).filter(s=>publishing?s.title&&s.body:s.title||s.body);
  const photoCaptions=Object.fromEntries(gallery.map(id=>[id,text(input.photoCaptions?.[id],160)]).filter(([,caption])=>caption));
  const gifts=(Array.isArray(input.gifts)?input.gifts:[]).slice(0,40).map(g=>{
    const raw=g?.price,price=raw!==''&&raw!=null&&Number.isFinite(Number(raw))&&Number(raw)>=0&&Number(raw)<=10000000
      ?Math.round(Number(raw)*100)/100:'';
    return {name:text(g?.name,120),description:text(g?.description,1000),price,url:safeUrl(g?.url),imageId:uuid(g?.imageId)?g.imageId:'',
      kind:g?.kind==='physical'?'physical':'symbolic'};
  }).filter(g=>publishing?g.name:g.name||g.description||g.price!==''||g.url||g.imageId);
  const order=Array.isArray(input.sectionOrder)?[...new Set(input.sectionOrder.filter(id=>sectionOrder.includes(id)))]:[];
  const coverStyle=['theme','photo','none'].includes(input.coverStyle)?input.coverStyle:(input.coverId?'photo':'theme');
  const pix={enabled:input.pix?.enabled===true,key:text(input.pix?.key,77),recipient:text(input.pix?.recipient,25),city:text(input.pix?.city,15)};
  if(publishing&&pix.enabled&&(!/^[\x21-\x7e]{1,77}$/.test(pix.key)||!pixText(pix.recipient)||!pixText(pix.city)))
    throw fail(400,'Informe a chave Pix, o recebedor e a cidade antes de publicar.');
  return {
    slug:input.slug,names:text(input.names,150)||'Nosso casamento',date:validDate(input.date)?input.date:'',
    useWorkspaceNames:input.useWorkspaceNames!==false,useWorkspaceDate:input.useWorkspaceDate!==false,
    theme:themes.includes(input.theme)?input.theme:'jardim',font:fonts.includes(input.font)?input.font:'editorial',
    bodyFont:fonts.includes(input.bodyFont)?input.bodyFont:'moderna',
    heroLayout:['left','center','split'].includes(input.heroLayout)?input.heroLayout:'center',
    accentColor:hex(input.accentColor,'#54745e'),backgroundColor:hex(input.backgroundColor,'#f5f2e9'),
    textColor:hex(input.textColor,'#293d34'),coverStyle,coverId:uuid(input.coverId)&&(!publishing||coverStyle==='photo')?input.coverId:'',
    coverPosition:['top','center','bottom'].includes(input.coverPosition)?input.coverPosition:'center',
    coverAlign:['left','center','right'].includes(input.coverAlign)?input.coverAlign:'center',
    coverOpacity:Math.max(0,Math.min(80,Number(input.coverOpacity)||0)),coverSlideshow:input.coverSlideshow===true,galleryAutoplay:input.galleryAutoplay===true,
    gallery,photoCaptions,sections,gifts,
    sectionOrder:[...order,...sectionOrder.filter(id=>!order.includes(id))],
    welcome:text(input.welcome,1500),story:text(input.story,6000),
    storyImageId:input.storyImageId===undefined?(gallery[0]||''):(uuid(input.storyImageId)?input.storyImageId:''),
    events,dressCode:text(input.dressCode,1500),
    travel:text(input.travel,2500),giftsUrl:safeUrl(input.giftsUrl),pix:publishing&&!pix.enabled?{enabled:false}:pix,faq,
    showMessages:input.showMessages===true,
    showCountdown:input.showCountdown!==false,showRsvp:input.showRsvp!==false,
  };
}
export function withWorkspace(site,workspace){
  const defaults=defaultSite(workspace);
  return {...site,names:site.useWorkspaceNames?defaults.names:site.names,
    date:site.useWorkspaceDate?defaults.date:site.date};
}
const mediaIds=site=>[...new Set([site?.coverId,site?.storyImageId,...(site?.gallery||[]),...(site?.gifts||[]).map(g=>g.imageId)].filter(uuid))];
function matchesImage(buffer,type){
  if(!Buffer.isBuffer(buffer))return false;
  if(type==='image/png')return buffer.length>=8&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if(type==='image/jpeg')return buffer.length>=3&&buffer[0]===255&&buffer[1]===216&&buffer[2]===255;
  return type==='image/webp'&&buffer.length>=12&&buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP';
}

export function createWeddingSiteRouter(db){
  const router=Router();
  async function workspace(tenantId){
    const {rows:[row]}=await db.query('SELECT t.id AS "tenantId",t.name AS "spaceName",s.first_partner_name AS "firstName",s.second_partner_name AS "secondName",s.wedding_date::text AS "weddingDate" FROM public.tenants t JOIN public.settings s ON s.tenant_id=t.id AND s.id=1 WHERE t.id=$1',[tenantId]);
    if(!row)throw fail(404,'Espaço não encontrado.');
    return row;
  }
  async function validateMedia(client,tenantId,site){
    const ids=mediaIds(site);
    if(!ids.length)return;
    const result=await client.query('SELECT id FROM public.wedding_site_media WHERE tenant_id=$1 AND id=ANY($2::uuid[])',[tenantId,ids]);
    if(result.rowCount!==ids.length)throw fail(400,'Uma das fotos não pertence a este espaço.');
  }
  router.get('/wedding-site',handle(async(req,res)=>{
    const id=req.authUser.tenantId;
    const [ws,site,media]=await Promise.all([workspace(id),
      db.query('SELECT slug,draft,published_at FROM public.wedding_sites WHERE tenant_id=$1',[id]),
      db.query('SELECT id,filename,created_at AS "createdAt" FROM public.wedding_site_media WHERE tenant_id=$1 ORDER BY created_at DESC',[id])]);
    const row=site.rows[0];
    res.json({draft:row?withWorkspace({...defaultSite(ws),...row.draft,
      storyImageId:row.draft?.storyImageId??row.draft?.gallery?.[0]??'',
      coverStyle:row.draft?.coverStyle||(row.draft?.coverId?'photo':'theme')},ws):defaultSite(ws),publishedSlug:row?.slug||null,
      publishedAt:row?.published_at||null,media:media.rows,workspace:ws});
  }));
  router.put('/wedding-site',handle(async(req,res)=>{
    const site=normalizeSite(req.body),id=req.authUser.tenantId;
    const client=await db.connect();
    try{
      await client.query('BEGIN');
      await validateMedia(client,id,site);
      await client.query('INSERT INTO public.wedding_sites (tenant_id,draft) VALUES ($1,$2) ON CONFLICT (tenant_id) DO UPDATE SET draft=excluded.draft,updated_at=now()',[id,site]);
      await client.query('COMMIT');res.json({draft:site});
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
  }));
  router.post('/wedding-site/publish',handle(async(req,res)=>{
    const id=req.authUser.tenantId,client=await db.connect();
    try{
      await client.query('BEGIN');
      const {rows:[row]}=await client.query('SELECT draft FROM public.wedding_sites WHERE tenant_id=$1 FOR UPDATE',[id]);
      if(!row)throw fail(400,'Salve o rascunho antes de publicar.');
      const site=normalizeSite(row.draft,{publishing:true});
      await validateMedia(client,id,site);
      await client.query('UPDATE public.wedding_sites SET slug=$1,published=$2,published_at=now() WHERE tenant_id=$3',[site.slug,site,id]);
      await client.query('COMMIT');res.json({publishedSlug:site.slug});
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
  }));
  router.post('/wedding-site/unpublish',handle(async(req,res)=>{
    await db.query('UPDATE public.wedding_sites SET slug=NULL,published=NULL,published_at=NULL WHERE tenant_id=$1',[req.authUser.tenantId]);
    res.status(204).end();
  }));
  router.get('/wedding-site/messages',handle(async(req,res)=>{
    const {rows}=await db.query(`SELECT id,author,body,status,created_at AS "createdAt" FROM public.wedding_site_messages
      WHERE tenant_id=$1 ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 200`,[req.authUser.tenantId]);
    res.json(rows);
  }));
  router.patch('/wedding-site/messages/:id',handle(async(req,res)=>{
    if(!uuid(req.params.id)||!['approved','rejected','pending'].includes(req.body?.status))throw fail(400,'Status inválido.');
    const {rows:[row]}=await db.query(`UPDATE public.wedding_site_messages SET status=$1 WHERE tenant_id=$2 AND id=$3
      RETURNING id,author,body,status,created_at AS "createdAt"`,[req.body.status,req.authUser.tenantId,req.params.id]);
    if(!row)throw fail(404,'Recado não encontrado.');
    res.json(row);
  }));
  router.delete('/wedding-site/messages/:id',handle(async(req,res)=>{
    if(!uuid(req.params.id))throw fail(404,'Recado não encontrado.');
    const result=await db.query('DELETE FROM public.wedding_site_messages WHERE tenant_id=$1 AND id=$2',[req.authUser.tenantId,req.params.id]);
    if(!result.rowCount)throw fail(404,'Recado não encontrado.');
    res.status(204).end();
  }));
  router.post('/wedding-site/media',raw({type:['image/jpeg','image/png','image/webp'],limit:MAX_SITE_IMAGE_BYTES}),handle(async(req,res)=>{
    const type=String(req.get('content-type')||'').split(';')[0],buffer=req.body;
    if(!matchesImage(buffer,type)||buffer.length>MAX_SITE_IMAGE_BYTES)throw fail(400,'Envie uma imagem JPEG, PNG ou WebP de até 20 MB.');
    let originalName;
    try{originalName=decodeURIComponent(String(req.get('x-file-name')||'Foto'))}catch{throw fail(400,'Nome de arquivo inválido.')}
    const filename=(text(originalName.replace(/\.[^.]+$/,''),145)||'Foto')+'.webp';
    const compressed=await compressSiteImage(buffer);
    const id=req.authUser.tenantId,client=await db.connect();
    try{
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['site-media:'+id]);
      const count=await client.query('SELECT count(*)::int AS n FROM public.wedding_site_media WHERE tenant_id=$1',[id]);
      if(count.rows[0].n>=40)throw fail(409,'A biblioteca comporta até 40 fotos.');
      const mediaId=randomUUID();
      await client.query('INSERT INTO public.wedding_site_media (id,tenant_id,filename,mime_type,content) VALUES ($1,$2,$3,$4,$5)',[mediaId,id,filename,'image/webp',compressed]);
      await client.query('COMMIT');res.status(201).json({id:mediaId,filename});
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
  }));
  router.get('/wedding-site/media/:id',handle(async(req,res)=>{
    if(!uuid(req.params.id))throw fail(404,'Foto não encontrada.');
    const {rows:[row]}=await db.query('SELECT mime_type,content FROM public.wedding_site_media WHERE tenant_id=$1 AND id=$2',[req.authUser.tenantId,req.params.id]);
    if(!row)throw fail(404,'Foto não encontrada.');
    res.type(row.mime_type).send(row.content);
  }));
  router.delete('/wedding-site/media/:id',handle(async(req,res)=>{
    if(!uuid(req.params.id))throw fail(404,'Foto não encontrada.');
    const id=req.authUser.tenantId,client=await db.connect();
    try{
      await client.query('BEGIN');
      const {rows:[site]}=await client.query('SELECT draft,published FROM public.wedding_sites WHERE tenant_id=$1 FOR UPDATE',[id]);
      if(site&&[...mediaIds(site.draft),...mediaIds(site.published)].includes(req.params.id))throw fail(409,'Remova a foto do rascunho e da versão publicada antes de excluí-la.');
      const result=await client.query('DELETE FROM public.wedding_site_media WHERE tenant_id=$1 AND id=$2',[id,req.params.id]);
      if(!result.rowCount)throw fail(404,'Foto não encontrada.');
      await client.query('COMMIT');res.status(204).end();
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}finally{client.release()}
  }));
  async function published(slug){
    if(!validSlug(slug))throw fail(404,'Site não encontrado.');
    const {rows:[row]}=await db.query('SELECT w.tenant_id,w.published,t.name AS "spaceName",s.first_partner_name AS "firstName",s.second_partner_name AS "secondName",s.wedding_date::text AS "weddingDate" FROM public.wedding_sites w JOIN public.tenants t ON t.id=w.tenant_id JOIN public.settings s ON s.tenant_id=w.tenant_id AND s.id=1 WHERE w.slug=$1 AND w.published IS NOT NULL',[slug]);
    if(!row)throw fail(404,'Site não encontrado ou ainda não publicado.');
    return row;
  }
  router.get('/wedding-sites/:slug',handle(async(req,res)=>{
    const row=await published(req.params.slug);
    res.json(withWorkspace(row.published,row));
  }));
  router.get('/wedding-sites/:slug/messages',handle(async(req,res)=>{
    const row=await published(req.params.slug);
    if(!row.published.showMessages)throw fail(404,'Recados indisponíveis.');
    const {rows}=await db.query(`SELECT author,body,created_at AS "createdAt" FROM public.wedding_site_messages
      WHERE tenant_id=$1 AND status='approved' ORDER BY created_at DESC LIMIT 100`,[row.tenant_id]);
    res.json(rows);
  }));
  router.post('/wedding-sites/:slug/messages',handle(async(req,res)=>{
    const row=await published(req.params.slug);
    if(!row.published.showMessages)throw fail(404,'Recados indisponíveis.');
    if(typeof req.body?.author!=='string'||typeof req.body?.body!=='string'||req.body.author.length>80||req.body.body.length>1000)
      throw fail(400,'Informe um nome de até 80 caracteres e um recado de até 1000 caracteres.');
    const author=text(req.body.author,80),body=text(req.body.body,1000);
    if(!author||!body)throw fail(400,'Informe seu nome e o recado.');
    await db.query('INSERT INTO public.wedding_site_messages (id,tenant_id,author,body) VALUES ($1,$2,$3,$4)',
      [randomUUID(),row.tenant_id,author,body]);
    res.status(201).json({status:'pending'});
  }));
  router.get('/wedding-sites/:slug/media/:id',handle(async(req,res)=>{
    const row=await published(req.params.slug);
    if(!uuid(req.params.id)||!mediaIds(row.published).includes(req.params.id))throw fail(404,'Foto não encontrada.');
    const {rows:[media]}=await db.query('SELECT mime_type,content FROM public.wedding_site_media WHERE tenant_id=$1 AND id=$2',[row.tenant_id,req.params.id]);
    if(!media)throw fail(404,'Foto não encontrada.');
    res.type(media.mime_type).send(media.content);
  }));
  router.post('/wedding-sites/:slug/resolve',handle(async(req,res)=>{
    const row=await published(req.params.slug);
    if(!row.published.showRsvp)throw fail(404,'A confirmação está desativada neste site.');
    const token=String(req.body?.token||'');
    if(!/^[a-f0-9]{48}$/i.test(token))throw fail(404,'Convite não encontrado para este casamento.');
    const guest=await db.query('SELECT 1 FROM public.guests WHERE tenant_id=$1 AND rsvp_token=$2',[row.tenant_id,token]);
    if(!guest.rowCount)throw fail(404,'Convite não encontrado para este casamento.');
    res.json({token});
  }));
  return router;
}
