import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { defaultSite, normalizeSite, validSlug, withWorkspace } from '../src/wedding-site.js';

test('configuração inicial usa o espaço e limita campos públicos',()=>{
  const workspace={tenantId:'12345678-1234-1234-1234-123456789012',spaceName:'Ana e Rui',
    firstName:'Ana Silva',secondName:'Rui Costa',weddingDate:'2027-10-16'};
  const site=defaultSite(workspace);
  assert.equal(site.names,'Ana e Rui');assert.equal(site.slug,'ana-e-rui-12345678');
  assert.ok(validSlug(site.slug));assert.ok(!validSlug('../outro'));
  const normalized=normalizeSite({...site,privateNotes:'não publicar',giftsUrl:'javascript:alert(1)',
    events:[{title:'Cerimônia',time:'15:30',mapUrl:'javascript:alert(1)'}],accentColor:'red'});
  assert.equal(normalized.privateNotes,undefined);assert.equal(normalized.giftsUrl,'');
  assert.equal(normalized.events[0].mapUrl,'');assert.equal(normalized.accentColor,'#54745e');
  assert.equal(withWorkspace(normalized,{...workspace,weddingDate:'2028-01-01'}).date,'2028-01-01');
  assert.throws(()=>normalizeSite({...site,slug:'UPPER'}));
  const custom=normalizeSite({...site,theme:'aquarela',font:'romantica',heroLayout:'split',
    coverStyle:'none',coverAlign:'right',sectionOrder:['gallery','story','gallery','unknown']});
  assert.equal(custom.theme,'aquarela');assert.equal(custom.font,'romantica');
  assert.equal(custom.coverStyle,'none');assert.equal(custom.coverAlign,'right');
  assert.deepEqual(custom.sectionOrder.slice(0,2),['gallery','story']);
  assert.equal(new Set(custom.sectionOrder).size,12);
  const gifts=normalizeSite({...site,coverSlideshow:true,gifts:[
    {name:'Cafeteira',price:'199.90',url:'https://example.com/item'},
    {name:'Sem link',price:-2,url:'javascript:alert(1)'},{description:'Rascunho'}
  ]},{publishing:true});
  assert.equal(gifts.coverSlideshow,true);assert.equal(gifts.gifts.length,2);
  assert.equal(gifts.gifts[0].price,199.9);assert.equal(gifts.gifts[1].price,'');assert.equal(gifts.gifts[1].url,'');
  const photoId=randomUUID();
  assert.equal(normalizeSite({...site,gallery:[photoId],storyImageId:undefined}).storyImageId,photoId);
  assert.equal(normalizeSite({...site,gallery:[photoId],storyImageId:''}).storyImageId,'');
  const newStyle=normalizeSite({...site,theme:'celestial',font:'vibes',bodyFont:'raleway',
    showMessages:true,pix:{enabled:true,key:'ana@example.com',recipient:'Ana Silva',city:'São Paulo'},
    gifts:[{name:'Viagem',kind:'symbolic',price:100}]},{publishing:true});
  assert.equal(newStyle.theme,'celestial');assert.equal(newStyle.bodyFont,'raleway');
  assert.equal(newStyle.gifts[0].kind,'symbolic');assert.equal(newStyle.showMessages,true);
  assert.throws(()=>normalizeSite({...site,pix:{enabled:true,key:'',recipient:'Ana',city:'São Paulo'}},{publishing:true}));
  assert.throws(()=>normalizeSite({...site,pix:{enabled:true,key:'abc',recipient:'Ana',city:'🎉'}},{publishing:true}));
  assert.deepEqual(normalizeSite({...site,pix:{enabled:false,key:'segredo'}},{publishing:true}).pix,{enabled:false});
});

test('rascunho, publicação, mídia e RSVP isolados por espaço',{skip:process.env.ALLOW_LOCAL_TENANCY_TESTS!=='true'},async()=>{
  const base=process.env.TEST_API_URL||'http://localhost:3001/api',suffix=randomUUID();
  async function call(path,method='GET',body,token,headers={}){
    const response=await fetch(base+path,{method,headers:{...(body&&!Buffer.isBuffer(body)?{'Content-Type':'application/json'}:{}),
      ...(token?{Authorization:'Bearer '+token}:{}),...headers},...(body?{body:Buffer.isBuffer(body)?body:JSON.stringify(body)}:{})});
    const content=response.headers.get('content-type')||'';
    return {status:response.status,data:response.status===204?null:content.includes('json')?await response.json():Buffer.from(await response.arrayBuffer())};
  }
  async function register(name){
    const r=await call('/auth/register','POST',{name,email:name+suffix+'@example.test',password:'Senha teste 123456',spaceName:name});
    assert.equal(r.status,201);return r.data.token;
  }
  const a=await register('Ana'),b=await register('Bruno');
  assert.equal((await call('/wedding-site')).status,401);
  const initial=(await call('/wedding-site','GET',undefined,a)).data;
  const other=(await call('/wedding-site','GET',undefined,b)).data;
  const slug=initial.draft.slug;
  assert.equal((await call('/wedding-sites/'+slug)).status,404);
  const png=await sharp({create:{width:8,height:8,channels:3,background:'#778866'}}).png().toBuffer();
  const media=await call('/wedding-site/media','POST',png,a,{'Content-Type':'image/png','X-File-Name':'capa.png'});
  assert.equal(media.status,201);
  assert.equal((await call('/wedding-site/media/'+media.data.id,'GET',undefined,b)).status,404);
  const giftMedia=await call('/wedding-site/media','POST',png,a,{'Content-Type':'image/png','X-File-Name':'presente.png'});
  assert.equal(giftMedia.status,201);
  const storyMedia=await call('/wedding-site/media','POST',png,a,{'Content-Type':'image/png','X-File-Name':'historia.png'});
  assert.equal(storyMedia.status,201);
  assert.equal((await call('/wedding-site','PUT',{...other.draft,storyImageId:storyMedia.data.id},b)).status,400);
  const large=await sharp(randomBytes(1600*1600*3),{raw:{width:1600,height:1600,channels:3}}).png().toBuffer();
  assert.ok(large.length>5*1024*1024);
  const largeUpload=await call('/wedding-site/media','POST',large,a,{'Content-Type':'image/png','X-File-Name':'grande.png'});
  assert.equal(largeUpload.status,201);assert.equal(largeUpload.data.filename,'grande.webp');
  const optimized=await call('/wedding-site/media/'+largeUpload.data.id,'GET',undefined,a);
  assert.equal((await sharp(optimized.data).metadata()).format,'webp');
  assert.ok(optimized.data.length<large.length);
  assert.equal((await call('/wedding-site/media','POST',Buffer.alloc(20*1024*1024+1),a,{'Content-Type':'image/png'})).status,413);
  assert.equal((await call('/wedding-site','PUT',{...other.draft,gifts:[{name:'Outro',imageId:giftMedia.data.id}]},b)).status,400);
  assert.equal((await call('/wedding-site','PUT',{...other.draft,coverId:media.data.id},b)).status,400);
  const draft={...initial.draft,coverStyle:'photo',coverId:media.data.id,coverSlideshow:true,gallery:[media.data.id],storyImageId:storyMedia.data.id,
    gifts:[{name:'Cafeteira',kind:'symbolic',price:199.9,imageId:giftMedia.data.id,url:'https://example.com/item'}],
    theme:'celestial',font:'vibes',bodyFont:'raleway',showMessages:true,
    pix:{enabled:true,key:'ana@example.com',recipient:'Ana Silva',city:'São Paulo'},story:'Nossa história'};
  assert.equal((await call('/wedding-site','PUT',draft,a)).status,200);
  assert.equal((await call('/wedding-sites/'+slug+'/media/'+media.data.id)).status,404);
  assert.equal((await call('/wedding-site/publish','POST',{},a)).status,200);
  const publicSite=await call('/wedding-sites/'+slug);
  assert.equal(publicSite.status,200);assert.equal(publicSite.data.story,'Nossa história');
  assert.equal(publicSite.data.tenant_id,undefined);assert.equal(publicSite.data.guests,undefined);
  assert.equal((await call('/wedding-sites/'+slug+'/media/'+media.data.id)).status,200);
  assert.equal(publicSite.data.gifts[0].name,'Cafeteira');
  assert.equal(publicSite.data.pix.key,'ana@example.com');assert.equal(publicSite.data.bodyFont,'raleway');
  const messagesPath='/wedding-sites/'+slug+'/messages';
  assert.deepEqual((await call(messagesPath)).data,[]);
  assert.equal((await call(messagesPath,'POST',{author:'',body:'Olá'})).status,400);
  assert.equal((await call(messagesPath,'POST',{author:'Bia',body:'Felicidades!'})).status,201);
  assert.deepEqual((await call(messagesPath)).data,[]);
  const messages=(await call('/wedding-site/messages','GET',undefined,a)).data;
  assert.equal(messages.length,1);assert.equal(messages[0].status,'pending');
  const messagePath='/wedding-site/messages/'+messages[0].id;
  assert.equal((await call(messagePath,'PATCH',{status:'approved'},b)).status,404);
  assert.equal((await call(messagePath,'PATCH',{status:'approved'},a)).status,200);
  const approved=(await call(messagesPath)).data;
  assert.equal(approved.length,1);assert.equal(approved[0].body,'Felicidades!');assert.equal(approved[0].id,undefined);
  assert.equal((await call(messagePath,'PATCH',{status:'rejected'},a)).status,200);
  assert.deepEqual((await call(messagesPath)).data,[]);
  assert.equal((await call(messagePath,'DELETE',undefined,b)).status,404);
  assert.equal((await call(messagePath,'DELETE',undefined,a)).status,204);
  assert.equal((await call('/wedding-sites/'+slug+'/media/'+giftMedia.data.id)).status,200);
  assert.equal((await call('/wedding-sites/'+slug+'/media/'+storyMedia.data.id)).status,200);
  assert.equal((await call('/wedding-site/media/'+storyMedia.data.id,'DELETE',undefined,a)).status,409);
  assert.equal((await call('/wedding-site/media/'+giftMedia.data.id,'DELETE',undefined,a)).status,409);
  assert.equal((await call('/wedding-site/media/'+media.data.id,'DELETE',undefined,a)).status,409);
  await call('/wedding-site','PUT',{...draft,story:'Rascunho novo'},a);
  assert.equal((await call('/wedding-sites/'+slug)).data.story,'Nossa história');
  await call('/wedding-site','PUT',{...other.draft,slug},b);
  assert.equal((await call('/wedding-site/publish','POST',{},b)).status,409);
  const guest=await call('/guests','POST',{name:'Convidada'},a);
  const foreign=await call('/guests','POST',{name:'Outra'},b);
  assert.equal((await call('/wedding-sites/'+slug+'/resolve','POST',{token:guest.data.rsvpToken})).status,200);
  assert.equal((await call('/wedding-sites/'+slug+'/resolve','POST',{token:foreign.data.rsvpToken})).status,404);
  assert.equal((await call('/wedding-site/unpublish','POST',{},a)).status,204);
  assert.equal((await call('/wedding-sites/'+slug)).status,404);
  assert.equal((await call(messagesPath)).status,404);
  assert.equal((await call('/wedding-site','GET',undefined,a)).data.draft.story,'Rascunho novo');
});
