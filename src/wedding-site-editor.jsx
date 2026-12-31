import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, Eye, Globe, ImagePlus, Maximize2, Monitor, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { api, authenticatedFetch, authenticatedUpload } from './api.js';
import { applyTheme, defaultSectionOrder, sectionLabels, siteFontFamilies, siteFonts, siteThemes, themeImage } from './site-themes.js';
import { WeddingSiteView } from './wedding-site-public.jsx';
import './wedding-site-editor.css';

const tabs=[['models','Temas'],['visual','Visual'],['content','Textos'],['events','Evento'],['photos','Fotos'],['gifts','Presentes'],['messages','Recados'],['share','Endereço']];
const emptyEvent=()=>({title:'',date:'',time:'',venue:'',address:'',mapUrl:''});
const emptyFaq=()=>({question:'',answer:''});
const emptyGift=()=>({name:'',description:'',price:'',url:'',imageId:'',kind:'symbolic'});
function Field({label,value,onChange,multiline=false,...props}){
  return <label className="wse-field"><span>{label}</span>{multiline?
    <textarea value={value||''} onChange={e=>onChange(e.target.value)} rows={4} {...props}/>:
    <input value={value??''} onChange={e=>onChange(e.target.value)} {...props}/>}</label>;
}
function Toggle({label,checked,onChange}){
  return <label className="wse-toggle"><input type="checkbox" checked={!!checked} onChange={e=>onChange(e.target.checked)}/><span>{label}</span></label>;
}
function Select({label,value,onChange,options}){
  return <label className="wse-field"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>
    {options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>;
}
function PhotoProgress({label,detail,value,onClose}){
  return <div className="wse-photo-progress" role="status" aria-live="polite">
    <div><strong>{label}</strong>{onClose&&<button onClick={onClose} aria-label="Fechar progresso"><X size={16}/></button>}</div>
    <progress max="100" value={value} aria-label={label}/>
    <small>{detail}</small>
  </div>;
}
function PreviewCanvas({site,urls,device,messages=[]}){
  const frame=useRef(null),[width,setWidth]=useState(0);
  useEffect(()=>{
    if(!frame.current)return;
    const observer=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));
    observer.observe(frame.current);
    return ()=>observer.disconnect();
  },[]);
  const desktop=device==='desktop',scale=desktop&&width?Math.min(1,width/900):1;
  const canvasStyle=desktop?{width:width>=900?'100%':900,zoom:scale}:undefined;
  return <div ref={frame} className={'wse-preview-frame '+(desktop?'':'is-mobile')}>
    <div className="wse-device-canvas" style={canvasStyle}><WeddingSiteView site={site} mediaUrl={id=>urls[id]} messages={messages} preview/></div>
  </div>;
}
function ExpandedPreview({site,urls,device,setDevice,onClose,messages}){
  const dialog=useRef(null);
  useEffect(()=>{const element=dialog.current;element.showModal();return ()=>element.close()},[]);
  return <dialog ref={dialog} className="wse-expanded" onCancel={e=>{e.preventDefault();onClose()}}>
    <header><strong>Prévia do site</strong><div className="wse-device">
      <button aria-label="Computador" aria-pressed={device==='desktop'} onClick={()=>setDevice('desktop')}><Monitor size={18}/></button>
      <button aria-label="Celular" aria-pressed={device==='mobile'} onClick={()=>setDevice('mobile')}><Smartphone size={18}/></button>
    </div><button aria-label="Fechar prévia" onClick={onClose}><X size={20}/></button></header>
    <PreviewCanvas site={site} urls={urls} device={device} messages={messages}/>
  </dialog>;
}
export function WeddingSiteEditor({timeline,settings,canEdit,notify,onPublished}){
  const [site,setSite]=useState(null),[saved,setSaved]=useState(''),[published,setPublished]=useState(''),[media,setMedia]=useState([]);
  const [urls,setUrls]=useState({}),urlRef=useRef({}),[tab,setTab]=useState('models'),[preview,setPreview]=useState(false);
  const [device,setDevice]=useState('desktop');
  const [expanded,setExpanded]=useState(false);
  const [workspace,setWorkspace]=useState({});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState('');
  const [uploadProgress,setUploadProgress]=useState(null),[failedMedia,setFailedMedia]=useState([]);
  const [messages,setMessages]=useState([]),[messagesLoading,setMessagesLoading]=useState(false);
  const uploadController=useRef(null);
  useEffect(()=>{
    let active=true;
    api('/wedding-site').then(data=>{
      if(!active)return;
      setSite(data.draft);setSaved(JSON.stringify(data.draft));setPublished(data.publishedSlug||'');setMedia(data.media);setWorkspace(data.workspace);
    }).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[]);
  useEffect(()=>{
    if(tab!=='messages')return;
    let active=true;setMessagesLoading(true);
    api('/wedding-site/messages').then(rows=>{if(active)setMessages(rows)})
      .catch(reason=>{if(active)setError(reason.message)}).finally(()=>{if(active)setMessagesLoading(false)});
    return ()=>{active=false};
  },[tab]);
  const moderate=async (id,status)=>{
    if(status==='delete'&&!window.confirm('Excluir este recado permanentemente?'))return;
    setBusy(true);setError('');
    try{
      const result=await api('/wedding-site/messages/'+id,{method:status==='delete'?'DELETE':'PATCH',
        ...(status==='delete'?{}:{body:JSON.stringify({status})})});
      setMessages(previous=>status==='delete'?previous.filter(m=>m.id!==id):previous.map(m=>m.id===id?result:m));
      notify(status==='delete'?'Recado excluído':'Recado atualizado');
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  useEffect(()=>{
    const controller=new AbortController();
    const pending=media.filter(item=>!urlRef.current[item.id]);
    let next=0;
    setFailedMedia([]);
    const worker=async()=>{
      while(!controller.signal.aborted&&next<pending.length){
        const item=pending[next++];
        try{
          const response=await authenticatedFetch('/wedding-site/media/'+item.id,{signal:controller.signal});
          if(!response.ok)throw Error('Foto indisponível');
          const blob=await response.blob();
          if(controller.signal.aborted)return;
          const url=URL.createObjectURL(blob);
          urlRef.current[item.id]=url;setUrls({...urlRef.current});
        }catch{
          if(!controller.signal.aborted)setFailedMedia(previous=>[...previous,item.id]);
        }
      }
    };
    for(let i=0;i<Math.min(4,pending.length);i++)worker();
    return ()=>controller.abort();
  },[media]);
  useEffect(()=>()=>{uploadController.current?.abort();Object.values(urlRef.current).forEach(url=>URL.revokeObjectURL(url))},[]);
  const update=(key,value)=>setSite(previous=>({...previous,[key]:value}));
  const updateItem=(key,index,field,value)=>update(key,site[key].map((item,i)=>i===index?{...item,[field]:value}:item));
  const removeItem=(key,index)=>update(key,site[key].filter((_,i)=>i!==index));
  const movePhoto=(id,offset)=>{
    const gallery=[...site.gallery],index=gallery.indexOf(id),next=index+offset;
    if(index<0||next<0||next>=gallery.length)return;
    [gallery[index],gallery[next]]=[gallery[next],gallery[index]];update('gallery',gallery);
  };
  const moveSection=(id,offset)=>{
    const order=[...(site.sectionOrder||defaultSectionOrder)],index=order.indexOf(id),next=index+offset;
    if(index<0||next<0||next>=order.length)return;
    [order[index],order[next]]=[order[next],order[index]];update('sectionOrder',order);
  };
  const moveGift=(index,offset)=>{
    const gifts=[...(site.gifts||[])],next=index+offset;
    if(next<0||next>=gifts.length)return;
    [gifts[index],gifts[next]]=[gifts[next],gifts[index]];update('gifts',gifts);
  };
  const dirty=site&&JSON.stringify(site)!==saved;
  const saveDraft=async()=>{
    const result=await api('/wedding-site',{method:'PUT',body:JSON.stringify(site)});
    setSite(result.draft);setSaved(JSON.stringify(result.draft));
    return result.draft;
  };
  const save=async mode=>{
    setBusy(true);setError('');
    try{
      if(mode==='unpublish'){
        await api('/wedding-site/unpublish',{method:'POST'});setPublished('');await onPublished?.();notify('Site retirado do ar');
      }else{
        await saveDraft();
        if(mode==='publish'){
          const result=await api('/wedding-site/publish',{method:'POST'});
          setPublished(result.publishedSlug);await onPublished?.();notify('Site publicado');
        }else notify('Rascunho salvo');
      }
      setConfirm('');
    }catch(reason){setError(reason.message);setConfirm('')}
    finally{setBusy(false)}
  };
  const upload=async (files,{asCover=false,asStory=false,giftIndex=null}={})=>{
    setBusy(true);setError('');
    const controller=new AbortController();uploadController.current=controller;
    let completed=0;
    try{
      for(const file of files){
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)
          throw Error('Escolha fotos JPEG, PNG ou WebP de até 20 MB cada.');
      }
      for(const file of files){
        const index=completed;
        setUploadProgress({total:files.length,completed,index,phase:'upload',fraction:0,name:file.name});
        const item=await authenticatedUpload('/wedding-site/media',file,{
          signal:controller.signal,
          onProgress:(loaded,total)=>setUploadProgress({total:files.length,completed:index,index,phase:'upload',fraction:Math.min(.95,loaded/total*.95),name:file.name}),
          onTransferred:()=>setUploadProgress({total:files.length,completed:index,index,phase:'processing',fraction:.95,name:file.name}),
        });
        setMedia(previous=>[item,...previous]);
        if(asCover)setSite(previous=>({...previous,coverId:item.id,coverStyle:'photo'}));
        if(asStory)setSite(previous=>({...previous,storyImageId:item.id}));
        if(giftIndex!==null)setSite(previous=>({...previous,gifts:previous.gifts.map((gift,i)=>i===giftIndex?{...gift,imageId:item.id}:gift)}));
        completed++;
        setUploadProgress({total:files.length,completed,index,phase:completed===files.length?'done':'upload',fraction:0,name:file.name});
      }
    }catch(reason){
      if(!controller.signal.aborted){setError(reason.message);setUploadProgress({total:files.length,completed,index:completed,phase:'error',fraction:0,name:''})}
    }finally{uploadController.current=null;setBusy(false)}
  };
  const deleteMedia=async id=>{
    if(site.coverId===id||site.storyImageId===id||site.gallery.includes(id)||(site.gifts||[]).some(g=>g.imageId===id)){
      setError('Retire a foto da capa, de Nossa história, da galeria e dos presentes e salve o rascunho antes de excluí-la.');
      return;
    }
    if(!window.confirm('Excluir esta foto da biblioteca?'))return;
    setBusy(true);setError('');
    try{
      await api('/wedding-site/media/'+id,{method:'DELETE'});
      if(urlRef.current[id])URL.revokeObjectURL(urlRef.current[id]);
      delete urlRef.current[id];setUrls({...urlRef.current});setMedia(previous=>previous.filter(m=>m.id!==id));
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  const copy=async()=>{
    try{await navigator.clipboard.writeText(window.location.origin+'/casamento/'+published);notify('Link copiado')}
    catch{setError('Não foi possível copiar o link.')}
  };
  if(!site)return <div className="wse-loading" role={error?'alert':'status'}>{error||'Carregando editor…'}</div>;
  const loadedCount=media.filter(item=>Boolean(urls[item.id])).length;
  const libraryPending=media.length-loadedCount-failedMedia.length;
  const uploadActive=uploadProgress&&['upload','processing'].includes(uploadProgress.phase);
  const uploadPercent=uploadProgress?Math.min(100,Math.round((uploadProgress.completed+uploadProgress.fraction)/Math.max(1,uploadProgress.total)*100)):0;
  return <section className="wse-page">
    <div className="page-head"><div><p className="eyebrow">CONVIDADOS</p><h1>Site do <em>casamento</em></h1>
      <p>Monte a página do casal e compartilhe com seus convidados.</p></div></div>
    <div className="wse-status"><span className={published?'wse-live':''}><Globe size={15}/>{published?'Site publicado':'Rascunho privado'}</span>
      {published&&<><a href={'/casamento/'+published} target="_blank" rel="noreferrer">Abrir site</a><button onClick={copy}><Copy size={14}/>Copiar link</button></>}
      {dirty&&<small>Alterações não salvas</small>}
    </div>
    {canEdit&&<div className="wse-actions wse-top-actions">
      <button className="wse-secondary" disabled={busy} onClick={()=>save('draft')}>Salvar rascunho</button>
      <button className="primary" disabled={busy} onClick={()=>setConfirm('publish')}>{published?'Publicar atualização':'Publicar site'}</button>
      {published&&<button className="wse-danger" disabled={busy} onClick={()=>setConfirm('unpublish')}>Retirar do ar</button>}
    </div>}
    {error&&<p className="wse-error" role="alert">{error}</p>}
    {libraryPending>0&&<PhotoProgress label="Carregando biblioteca de fotos"
      detail={loadedCount+' de '+media.length+' fotos carregadas'+(failedMedia.length?' · '+failedMedia.length+' indisponíveis':'')}
      value={Math.round((loadedCount+failedMedia.length)/media.length*100)}/>}
    {failedMedia.length>0&&<div className="wse-error" role="status">{failedMedia.length} foto(s) da biblioteca não puderam ser carregadas.{' '}
      <button className="wse-secondary wse-library-retry" onClick={()=>setMedia(previous=>[...previous])}>Tentar novamente</button></div>}
    {uploadProgress&&<div className="wse-upload-progress">
      <PhotoProgress label={uploadProgress.phase==='done'?'Fotos enviadas':uploadProgress.phase==='error'?'Envio interrompido':
        uploadProgress.phase==='processing'?'Otimizando foto '+(uploadProgress.index+1)+' de '+uploadProgress.total:
        'Enviando foto '+(uploadProgress.index+1)+' de '+uploadProgress.total}
        detail={uploadProgress.completed+' de '+uploadProgress.total+' fotos concluídas · '+uploadPercent+'%'+(uploadActive&&uploadProgress.name?' · '+uploadProgress.name:'')}
        value={uploadPercent} onClose={!uploadActive?()=>setUploadProgress(null):undefined}/>
    </div>}
    {confirm&&<div className="wse-confirm" role="alert"><p>{confirm==='publish'?'A página e as fotos selecionadas ficarão públicas neste endereço.':'O endereço público ficará indisponível. O rascunho será mantido.'}</p>
      <div><button className="wse-secondary" onClick={()=>setConfirm('')} disabled={busy}>Cancelar</button>
        <button className="primary" onClick={()=>save(confirm)} disabled={busy}>Confirmar</button></div></div>}
    <div className="wse-workspace">
      <div className="wse-controls">
        <nav className="wse-tabs" aria-label="Seções do editor">{tabs.map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{label}</button>)}</nav>
        <fieldset disabled={!canEdit||busy} className="wse-fields">
          {tab==='models'&&<>
            <h2>Escolha um tema</h2><p>Explore as capas e veja o resultado na prévia. Você pode personalizar cada detalhe depois.</p>
            <div className="wse-models">{siteThemes.map(theme=><button type="button" key={theme.id}
              aria-pressed={site.theme===theme.id} className={'wse-model-card '+(site.theme===theme.id?'selected':'')}
              onClick={()=>setSite(applyTheme(site,theme.id))}>
              <span className={'wse-model-image '+(theme.light||!theme.image?'light':'')}
                style={{backgroundColor:theme.background,backgroundImage:themeImage(theme.id,true)?'url("'+themeImage(theme.id,true)+'")':undefined,color:theme.text}}>
                <small>CELEBRAÇÃO DE CASAMENTO</small><strong style={{fontFamily:siteFontFamilies[theme.font]}}>{site.names||'Ana e Rui'}</strong>
                <i style={{background:theme.accent}}/>
                {site.theme===theme.id&&<b className="wse-model-check"><Check size={15}/></b>}
              </span><span className="wse-model-caption"><strong>{theme.label}</strong><small>{theme.description}</small></span>
            </button>)}</div>
          </>}
          {tab==='visual'&&<>
            <h2>Identidade visual</h2><p>Escolha um tema e ajuste as cores e a tipografia.</p>
            <h3>Cores</h3>
            <div className="wse-colors">{[['accentColor','Destaque'],['backgroundColor','Fundo'],['textColor','Texto']].map(([key,label])=>
              <Field key={key} label={label} type="color" value={site[key]} onChange={v=>update(key,v)}/>)}</div>
            <h3>Fontes dos títulos</h3>
            <div className="wse-font-picker">{siteFonts.map(([id,label])=><button key={id} type="button" aria-pressed={site.font===id}
              onClick={()=>update('font',id)}><strong style={{fontFamily:siteFontFamilies[id]}}>Ana e Rui</strong><small>{label}</small></button>)}</div>
            <Select label="Fonte dos textos" value={site.bodyFont||'moderna'} onChange={v=>update('bodyFont',v)} options={siteFonts}/>
            <Select label="Layout da capa" value={site.heroLayout} onChange={v=>update('heroLayout',v)}
              options={[['left','Texto à esquerda'],['center','Centrada'],['split','Foto ao lado']]}/>
            <Select label="Imagem de fundo" value={site.coverStyle||'theme'} onChange={v=>update('coverStyle',v)}
              options={[['theme','Imagem do tema'],['photo','Minha foto'],['none','Sem imagem']]}/>
            {site.coverStyle==='photo'&&<>
              {site.coverId&&urls[site.coverId]&&<img className="wse-cover-sample" src={urls[site.coverId]} alt="Foto de fundo selecionada"/>}
              <Select label="Escolher foto da biblioteca" value={site.coverId||''} onChange={v=>update('coverId',v)}
                options={[['','Selecione uma foto'],...media.map(m=>[m.id,m.filename])]}/>
              <label className="wse-upload"><ImagePlus size={18}/>Enviar foto de fundo<input type="file" accept="image/jpeg,image/png,image/webp"
                onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)upload([file],{asCover:true})}}/></label>
            </>}
            <Toggle label="Alternar fotos no fundo" checked={site.coverSlideshow} onChange={v=>update('coverSlideshow',v)}/>
            {site.coverSlideshow&&<p>Com uma foto de fundo própria, o site alterna entre ela e as fotos selecionadas na galeria.</p>}
            <Select label="Posição horizontal" value={site.coverAlign||'center'} onChange={v=>update('coverAlign',v)}
              options={[['left','Esquerda'],['center','Centro'],['right','Direita']]}/>
            <Select label="Posição da foto de capa" value={site.coverPosition} onChange={v=>update('coverPosition',v)}
              options={[['top','Topo'],['center','Centro'],['bottom','Base']]}/>
            <Field label={'Escurecimento da capa · '+site.coverOpacity+'%'} type="range" min="0" max="80" value={site.coverOpacity} onChange={v=>update('coverOpacity',Number(v))}/>
          </>}
          {tab==='content'&&<>
            <h2>Textos do site</h2>
            <Toggle label="Usar nomes dos noivos do espaço" checked={site.useWorkspaceNames} onChange={v=>{
              const names=[workspace.firstName,workspace.secondName].filter(Boolean).map(n=>n.trim().split(/\s+/)[0]).join(' e ')||workspace.spaceName;
              setSite(previous=>({...previous,useWorkspaceNames:v,...(v?{names}: {})}));
            }}/>
            {!site.useWorkspaceNames&&<Field label="Nomes na capa" value={site.names} onChange={v=>update('names',v)} maxLength={150}/>}
            <Toggle label="Usar data do espaço" checked={site.useWorkspaceDate} onChange={v=>
              setSite(previous=>({...previous,useWorkspaceDate:v,...(v?{date:workspace.weddingDate||''}:{})}))}/>
            {!site.useWorkspaceDate&&<Field label="Data" type="date" value={site.date} onChange={v=>update('date',v)}/>}
            <Toggle label="Mostrar contagem regressiva" checked={site.showCountdown} onChange={v=>update('showCountdown',v)}/>
            <Field label="Mensagem de boas-vindas" multiline maxLength={1500} value={site.welcome} onChange={v=>update('welcome',v)}/>
            <Field label="Nossa história" multiline maxLength={6000} value={site.story} onChange={v=>update('story',v)}/>
            <div className="wse-story-picker">
              <h3>Foto de Nossa história</h3>
              <p>Esta foto aparece ao lado do texto do casal. Você pode escolhê-la independentemente da galeria.</p>
              {site.storyImageId&&urls[site.storyImageId]?<img className="wse-story-sample" src={urls[site.storyImageId]} alt="Prévia da foto de Nossa história"/>:
                <div className="wse-story-empty">Nenhuma foto selecionada</div>}
              <Select label="Foto da seção" value={site.storyImageId||''} onChange={v=>update('storyImageId',v)}
                options={[['','Sem foto'],...media.map(m=>[m.id,m.filename])]}/>
              <label className="wse-upload"><ImagePlus size={16}/>Enviar foto para Nossa história
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
                  const file=e.target.files?.[0];e.target.value='';if(file)upload([file],{asStory:true});
                }}/></label>
              {site.storyImageId&&<button className="wse-secondary" onClick={()=>update('storyImageId','')}>Remover foto da seção</button>}
            </div>
            <Field label="Traje e orientações" multiline maxLength={1500} value={site.dressCode} onChange={v=>update('dressCode',v)}/>
            <Field label="Hospedagem e transporte" multiline maxLength={2500} value={site.travel} onChange={v=>update('travel',v)}/>
            <h3>Perguntas frequentes</h3>
            {site.faq.map((item,i)=><div className="wse-item" key={i}>
              <Field label="Pergunta" value={item.question} onChange={v=>updateItem('faq',i,'question',v)} maxLength={160}/>
              <Field label="Resposta" multiline value={item.answer} onChange={v=>updateItem('faq',i,'answer',v)} maxLength={1500}/>
              <button onClick={()=>removeItem('faq',i)}><Trash2 size={14}/>Remover</button></div>)}
            <button className="wse-secondary" disabled={site.faq.length>=12} onClick={()=>update('faq',[...site.faq,emptyFaq()])}><Plus size={15}/>Adicionar pergunta</button>
            <h3>Seções personalizadas</h3>
            {site.sections.map((item,i)=><div className="wse-item" key={i}>
              <Field label="Título da seção" value={item.title} onChange={v=>updateItem('sections',i,'title',v)} maxLength={100}/>
              <Field label="Texto" multiline value={item.body} onChange={v=>updateItem('sections',i,'body',v)} maxLength={4000}/>
              <button onClick={()=>removeItem('sections',i)}><Trash2 size={14}/>Remover seção</button></div>)}
            <button className="wse-secondary" disabled={site.sections.length>=8} onClick={()=>update('sections',[...site.sections,{title:'',body:''}])}><Plus size={15}/>Adicionar seção</button>
            <h3>Ordem das seções</h3><p>Organize a sequência da página pública.</p>
            <div className="wse-section-order">{(site.sectionOrder||defaultSectionOrder).map((id,i,order)=><div key={id}>
              <span>{sectionLabels[id]}</span><button aria-label={'Mover '+sectionLabels[id]+' para cima'} disabled={i===0} onClick={()=>moveSection(id,-1)}><ArrowUp size={15}/></button>
              <button aria-label={'Mover '+sectionLabels[id]+' para baixo'} disabled={i===order.length-1} onClick={()=>moveSection(id,1)}><ArrowDown size={15}/></button></div>)}</div>
          </>}
          {tab==='events'&&<>
            <h2>Informações do evento</h2><p>Adicione somente os dados que devem aparecer para os convidados.</p>
            {timeline.length>0&&<Select label="Copiar do roteiro" value="" onChange={id=>{
              const event=timeline.find(t=>String(t.id)===id);
              if(event&&site.events.length<12)update('events',[...site.events,{...emptyEvent(),title:event.title,time:event.time||'',venue:event.location||'',date:settings.weddingDate||''}]);
            }} options={[['','Selecione um evento'],...timeline.map(t=>[String(t.id),t.title])]}/>}
            {site.events.map((event,i)=><div className="wse-item" key={i}>
              <Field label="Nome do evento" value={event.title} onChange={v=>updateItem('events',i,'title',v)} maxLength={100}/>
              <div className="wse-row"><Field label="Data" type="date" value={event.date} onChange={v=>updateItem('events',i,'date',v)}/>
                <Field label="Horário" type="time" value={event.time} onChange={v=>updateItem('events',i,'time',v)}/></div>
              <Field label="Local" value={event.venue} onChange={v=>updateItem('events',i,'venue',v)} maxLength={160}/>
              <Field label="Endereço" value={event.address} onChange={v=>updateItem('events',i,'address',v)} maxLength={250}/>
              <Field label="Link do mapa (opcional)" type="url" value={event.mapUrl} onChange={v=>updateItem('events',i,'mapUrl',v)}/>
              <button onClick={()=>removeItem('events',i)}><Trash2 size={14}/>Remover evento</button>
            </div>)}
            <button className="wse-secondary" disabled={site.events.length>=12} onClick={()=>update('events',[...site.events,emptyEvent()])}><Plus size={15}/>Adicionar evento</button>
            <Toggle label="Exibir confirmação de presença" checked={site.showRsvp} onChange={v=>update('showRsvp',v)}/>
          </>}
          {tab==='photos'&&<>
            <h2>Fotos do casal</h2><p>Envie imagens JPEG, PNG ou WebP de até 20 MB. As novas fotos são otimizadas automaticamente.</p>
            <Toggle label="Avançar fotos automaticamente no carrossel" checked={site.galleryAutoplay} onChange={v=>update('galleryAutoplay',v)}/>
            <label className="wse-upload"><ImagePlus size={18}/>Enviar fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple
              onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)upload(files)}}/></label>
            {site.coverId&&<button className="wse-secondary" onClick={()=>setSite(p=>({...p,coverId:'',coverStyle:'theme'}))}>Remover foto de capa</button>}
            <div className="wse-library">{media.map(item=><article key={item.id}>
              {urls[item.id]?<img src={urls[item.id]} alt={item.filename}/>:<div className="wse-placeholder"/>}
              <small>{item.filename}</small><button onClick={()=>setSite(p=>({...p,coverId:item.id,coverStyle:'photo'}))}>{site.coverId===item.id&&site.coverStyle==='photo'?'Capa selecionada':'Usar na capa'}</button>
              <button onClick={()=>update('storyImageId',item.id)}>{site.storyImageId===item.id?'Foto de Nossa história':'Usar em Nossa história'}</button>
              <button onClick={()=>update('gallery',site.gallery.includes(item.id)?site.gallery.filter(id=>id!==item.id):[...site.gallery,item.id].slice(0,24))}>
                {site.gallery.includes(item.id)?'Retirar da galeria':'Adicionar à galeria'}</button>
              {site.gallery.includes(item.id)&&<>
                <small>Posição {site.gallery.indexOf(item.id)+1} na galeria</small>
                <Field label="Legenda" value={site.photoCaptions?.[item.id]||''} maxLength={160}
                  onChange={v=>update('photoCaptions',{...site.photoCaptions,[item.id]:v})}/>
                <div className="wse-photo-order">
                  <button aria-label="Mover foto para antes" disabled={site.gallery.indexOf(item.id)===0} onClick={()=>movePhoto(item.id,-1)}><ArrowUp size={14}/>Antes</button>
                  <button aria-label="Mover foto para depois" disabled={site.gallery.indexOf(item.id)===site.gallery.length-1} onClick={()=>movePhoto(item.id,1)}><ArrowDown size={14}/>Depois</button>
                </div>
              </>}
              <button className="wse-danger" onClick={()=>deleteMedia(item.id)}>Excluir foto</button>
            </article>)}</div>
          </>}
          {tab==='gifts'&&<>
            <h2>Lista de presentes</h2><p>Crie presentes simbólicos ou físicos. Com Pix ativo, o convidado pode adicioná-los ao carrinho.</p>
            <div className="wse-item wse-pix-settings"><h3>Configuração Pix</h3>
              <Toggle label="Receber presentes por Pix" checked={site.pix?.enabled} onChange={v=>update('pix',{...site.pix,enabled:v})}/>
              {site.pix?.enabled&&<>
                <p>O botão “Presentear com Pix” abrirá a chave e o QR Code no site. Você pode receber um valor livre mesmo sem cadastrar presentes.</p>
                <p>Prefira uma chave aleatória se quiser evitar divulgar dados pessoais. Salve e publique para atualizar o site.</p>
                <Field label="Chave Pix" value={site.pix?.key} onChange={v=>update('pix',{...site.pix,key:v})} maxLength={77}/>
                <Field label="Nome do recebedor" value={site.pix?.recipient} onChange={v=>update('pix',{...site.pix,recipient:v})} maxLength={25}/>
                <Field label="Cidade do recebedor" value={site.pix?.city} onChange={v=>update('pix',{...site.pix,city:v})} maxLength={15}/>
              </>}
            </div>
            <Field label="Link de uma lista externa (opcional)" type="url" value={site.giftsUrl} onChange={v=>update('giftsUrl',v)}/>
            {(site.gifts||[]).map((gift,i)=><div className="wse-item wse-gift-item" key={i}>
              <Field label="Nome do presente" value={gift.name} onChange={v=>updateItem('gifts',i,'name',v)} maxLength={120}/>
              <Select label="Tipo de presente" value={gift.kind||'symbolic'} onChange={v=>updateItem('gifts',i,'kind',v)}
                options={[['symbolic','Simbólico'],['physical','Físico']]}/>
              <Field label="Descrição" multiline value={gift.description} onChange={v=>updateItem('gifts',i,'description',v)} maxLength={1000}/>
              <Field label="Valor sugerido (R$)" type="number" min="0" max="10000000" step="0.01" value={gift.price} onChange={v=>updateItem('gifts',i,'price',v)}/>
              <Field label="Link HTTPS para comprar" type="url" value={gift.url} onChange={v=>updateItem('gifts',i,'url',v)}/>
              <Select label="Foto do presente (opcional)" value={gift.imageId||''} onChange={v=>updateItem('gifts',i,'imageId',v)}
                options={[['','Sem foto'],...media.map(m=>[m.id,m.filename])]}/>
              <label className="wse-upload"><ImagePlus size={16}/>Enviar foto do presente<input type="file" accept="image/jpeg,image/png,image/webp"
                onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)upload([file],{giftIndex:i})}}/></label>
              {gift.imageId&&urls[gift.imageId]&&<img className="wse-cover-sample" src={urls[gift.imageId]} alt="Foto do presente"/>}
              <div className="wse-photo-order">
                <button aria-label="Mover presente para cima" disabled={i===0} onClick={()=>moveGift(i,-1)}><ArrowUp size={14}/>Subir</button>
                <button aria-label="Mover presente para baixo" disabled={i===(site.gifts||[]).length-1} onClick={()=>moveGift(i,1)}><ArrowDown size={14}/>Descer</button>
                <button onClick={()=>removeItem('gifts',i)}><Trash2 size={14}/>Remover</button>
              </div>
            </div>)}
            <button className="wse-secondary" disabled={(site.gifts||[]).length>=40} onClick={()=>update('gifts',[...(site.gifts||[]),emptyGift()])}><Plus size={15}/>Adicionar presente</button>
          </>}
          {tab==='messages'&&<>
            <h2>Recados dos convidados</h2>
            <Toggle label="Permitir recados no site" checked={site.showMessages} onChange={v=>update('showMessages',v)}/>
            <p>Os recados enviados ficam pendentes até a aprovação de um organizador.</p>
            <h3>Moderação</h3>
            {messagesLoading&&<p>Carregando recados…</p>}
            {!messagesLoading&&!messages.length&&<p>Ainda não há recados.</p>}
            {messages.map(message=><article key={message.id} className="wse-item wse-message-item">
              <strong>{message.author}</strong><small>{({pending:'Pendente',approved:'Aprovado',rejected:'Recusado'})[message.status]}</small>
              <p>{message.body}</p><div className="wse-message-actions">
                {message.status!=='approved'&&<button className="wse-secondary" onClick={()=>moderate(message.id,'approved')}>Aprovar</button>}
                {message.status!=='rejected'&&<button className="wse-secondary" onClick={()=>moderate(message.id,'rejected')}>Recusar</button>}
                <button className="wse-danger" onClick={()=>moderate(message.id,'delete')}><Trash2 size={14}/>Excluir</button>
              </div>
            </article>)}
          </>}
          {tab==='share'&&<>
            <h2>Endereço e publicação</h2><p>O endereço identifica este espaço. Salvar um rascunho mantém a versão publicada intacta.</p>
            <Field label="Endereço do site" value={site.slug} onChange={v=>update('slug',v.toLowerCase().replace(/[^a-z0-9-]/g,''))} maxLength={80}/>
            <p className="wse-url">{window.location.origin}/casamento/{site.slug}</p>
            <p>Ao alterar o endereço e publicar, o link anterior deixará de funcionar.</p>
          </>}
        </fieldset>
      </div>
      <aside className={'wse-preview '+(preview?'open':'')}>
        <header><div><Eye size={17}/><strong>Prévia ao vivo</strong></div>
          <div className="wse-device"><button aria-label="Computador" aria-pressed={device==='desktop'} onClick={()=>setDevice('desktop')}><Monitor size={17}/></button>
          <button aria-label="Celular" aria-pressed={device==='mobile'} onClick={()=>setDevice('mobile')}><Smartphone size={17}/></button></div>
          <button aria-label="Expandir prévia" title="Expandir prévia" onClick={()=>setExpanded(true)}><Maximize2 size={17}/></button>
          <button className="wse-mobile-preview-toggle" onClick={()=>setPreview(!preview)}>{preview?'Ocultar':'Mostrar'}</button></header>
        <PreviewCanvas site={site} urls={urls} device={device} messages={messages.filter(m=>m.status==='approved')}/>
      </aside>
    </div>
    {expanded&&<ExpandedPreview site={site} urls={urls} device={device} setDevice={setDevice} onClose={()=>setExpanded(false)}
      messages={messages.filter(m=>m.status==='approved')}/>}
  </section>;
}
