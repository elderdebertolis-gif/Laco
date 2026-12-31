import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, CalendarDays, Clock3, Gift, Heart, MapPin, Menu, Navigation, Pause, Play, Send, X } from 'lucide-react';
import { apiUrl, publicApiFetch } from './api.js';
import { RsvpPage } from './rsvp.jsx';
import { defaultSectionOrder, invitationToken, siteFontFamilies, themeFor, themeImage } from './site-themes.js';
import './site-fonts.css';
import './wedding-site.css';

const dateLabel=value=>value?new Date(value+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'}):'';
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}};
const mapLink=event=>https(event.mapUrl)||(event.address?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(event.address):'');
const onAccent=hex=>{
  const rgb=(/^#[0-9a-f]{6}$/i.test(hex||'')?hex:'#54745e').slice(1).match(/../g).map(v=>{
    const n=parseInt(v,16)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
  });
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.179?'#17231b':'#ffffff';
};
function Countdown({date}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer)},[]);
  const seconds=Math.max(0,Math.floor((new Date(date+'T00:00:00').getTime()-now)/1000));
  const parts=[['dias',Math.floor(seconds/86400)],['horas',Math.floor(seconds%86400/3600)],
    ['minutos',Math.floor(seconds%3600/60)],['segundos',seconds%60]];
  return <div className="ws-countdown">{parts.map(([label,value])=><div key={label}><strong>{String(value).padStart(2,'0')}</strong><span>{label}</span></div>)}</div>;
}
function RsvpAccess({site,preview}){
  const [value,setValue]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submit=async e=>{
    e.preventDefault();const token=invitationToken(value);
    if(!token){setError('Cole o link ou código do seu convite.');return}
    if(preview){setError('A confirmação fica disponível no site publicado.');return}
    setBusy(true);setError('');
    try{
      const response=await publicApiFetch('/wedding-sites/'+encodeURIComponent(site.slug)+'/resolve',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'Convite não encontrado.');
      window.location.assign('/casamento/'+encodeURIComponent(site.slug)+'?convite='+encodeURIComponent(data.token));
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <form className="ws-rsvp-form" onSubmit={submit}>
    <label><span>Link ou código do convite</span><input value={value} onChange={e=>setValue(e.target.value)} placeholder="Cole seu convite aqui" required/></label>
    <button disabled={busy}><Send size={16}/>{busy?'Verificando…':'Abrir meu convite'}</button>
    {error&&<p role="alert">{error}</p>}
  </form>;
}
function GalleryLightbox({items,index,onIndex,onClose}){
  const ref=useRef(null);
  useEffect(()=>{const dialog=ref.current;dialog.showModal();return ()=>dialog.close()},[]);
  return <dialog ref={ref} className="ws-lightbox" onCancel={e=>{e.preventDefault();onClose()}}
    onKeyDown={e=>{if(e.key==='ArrowRight')onIndex((index+1)%items.length);if(e.key==='ArrowLeft')onIndex((index+items.length-1)%items.length)}}>
    <button className="ws-lightbox-close" onClick={onClose} aria-label="Fechar foto"><X/></button>
    <img src={items[index].url} alt={items[index].caption||'Foto do casal'}/>
    <div><button onClick={()=>onIndex((index+items.length-1)%items.length)} aria-label="Foto anterior"><ArrowLeft/></button>
      <span>{items[index].caption||((index+1)+' / '+items.length)}</span>
      <button onClick={()=>onIndex((index+1)%items.length)} aria-label="Próxima foto"><ArrowRight/></button></div>
  </dialog>;
}
function CoverSlides({slides,position,enabled}){
  const [index,setIndex]=useState(0),[paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const count=slides.length,current=index%Math.max(1,count);
  useEffect(()=>{
    if(!enabled||count<2||paused)return;
    const timer=setInterval(()=>setIndex(i=>(i+1)%count),6000);
    return ()=>clearInterval(timer);
  },[enabled,count,paused]);
  if(!count)return null;
  return <>
    <div key={slides[current]} className="ws-cover" style={{backgroundImage:'url("'+slides[current]+'")',backgroundPosition:position}}/>
    {enabled&&count>1&&<div className="ws-cover-controls" aria-label="Fotos de fundo">
      <button aria-label="Foto de fundo anterior" onClick={()=>setIndex((current+count-1)%count)}><ArrowLeft size={15}/></button>
      <button aria-label={paused?'Reproduzir fotos':'Pausar fotos'} onClick={()=>setPaused(!paused)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>
      <span>{current+1} / {count}</span>
      <button aria-label="Próxima foto de fundo" onClick={()=>setIndex((current+1)%count)}><ArrowRight size={15}/></button>
    </div>}
  </>;
}
function PhotoCarousel({items,onOpen,autoplay}){
  const [index,setIndex]=useState(0),strip=useRef(null),touch=useRef(null);
  const [paused,setPaused]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [interacting,setInteracting]=useState(false);
  const current=index%Math.max(1,items.length);
  const move=offset=>setIndex((current+offset+items.length)%items.length);
  useEffect(()=>{
    if(!autoplay||paused||interacting||items.length<2)return;
    const timer=setInterval(()=>setIndex(i=>(i+1)%items.length),6000);
    return ()=>clearInterval(timer);
  },[autoplay,paused,interacting,items.length,current]);
  useEffect(()=>{
    const container=strip.current,selected=container?.querySelector('[aria-current="true"]');
    if(!container||!selected)return;
    const a=container.getBoundingClientRect(),b=selected.getBoundingClientRect();
    if(b.left<a.left||b.right>a.right)container.scrollBy({left:b.left-a.left-(a.width-b.width)/2,behavior:'smooth'});
  },[current,items.length]);
  if(!items.length)return null;
  const item=items[current];
  return <div className="ws-carousel" role="region" aria-label="Carrossel de fotos" tabIndex={0}
    onMouseEnter={()=>setInteracting(true)} onMouseLeave={()=>setInteracting(false)}
    onFocus={()=>setInteracting(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setInteracting(false)}}
    onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'){e.preventDefault();move(1)}}}
    onTouchStart={e=>{touch.current=e.touches[0].clientX}} onTouchEnd={e=>{
      if(touch.current===null)return;const delta=e.changedTouches[0].clientX-touch.current;
      if(Math.abs(delta)>45&&items.length>1)move(delta<0?1:-1);touch.current=null;
    }}>
    <div className="ws-carousel-main">
      <button className="ws-carousel-open" onClick={()=>onOpen(current)} aria-label="Ampliar foto">
        <img src={item.url} alt={item.caption||'Foto do casal'}/>
      </button>
      {items.length>1&&<><button className="ws-carousel-prev" onClick={()=>move(-1)} aria-label="Foto anterior"><ArrowLeft/></button>
        <button className="ws-carousel-next" onClick={()=>move(1)} aria-label="Próxima foto"><ArrowRight/></button></>}
    </div>
    <div className="ws-carousel-caption" aria-live={autoplay&&!paused&&!interacting?'off':'polite'}>
      <span>{item.caption}</span><small>{current+1} / {items.length}</small>
      {autoplay&&items.length>1&&<button className="ws-carousel-pause" aria-label={paused?'Reproduzir carrossel':'Pausar carrossel'}
        onClick={()=>setPaused(!paused)}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>}
    </div>
    {items.length>1&&<div className="ws-carousel-thumbs" ref={strip}>{items.map((photo,i)=>
      <button key={photo.id} aria-current={i===current?'true':undefined} aria-label={'Ver foto '+(i+1)} onClick={()=>setIndex(i)}>
        <img src={photo.url} alt=""/></button>)}</div>}
  </div>;
}
const money=value=>Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function WeddingSiteView({site,mediaUrl,preview=false}){
  const [menu,setMenu]=useState(false),[dockMenu,setDockMenu]=useState(false),[lightbox,setLightbox]=useState(null);
  const theme=themeFor(site.theme);
  const coverStyle=site.coverStyle||(site.coverId?'photo':'theme');
  const cover=coverStyle==='photo'&&site.coverId?mediaUrl(site.coverId):coverStyle==='theme'?themeImage(site.theme):'';
  const light=Boolean(coverStyle==='theme'&&theme.light);
  const split=site.heroLayout==='split'&&Boolean(cover);
  const photoOverlay=Boolean(cover&&!light&&!split);
  const gallery=(site.gallery||[]).map(id=>({id,url:mediaUrl(id),caption:site.photoCaptions?.[id]||''})).filter(item=>item.url);
  const slides=cover?[cover,...(site.coverSlideshow&&coverStyle==='photo'?gallery.map(g=>g.url).filter(url=>url!==cover):[])]:[];
  const gifts=(site.gifts||[]).filter(g=>g.name);
  const nav=[site.story&&['historia','Nossa história'],site.events?.length>0&&['evento','O evento'],
    gallery.length>0&&['fotos','Fotos'],(gifts.length>0||https(site.giftsUrl))&&['presentes','Presentes'],site.showRsvp&&['confirmacao','RSVP']].filter(Boolean);
  const style={'--ws-accent':site.accentColor,'--ws-on-accent':onAccent(site.accentColor),'--ws-bg':site.backgroundColor,
    '--ws-ink':site.textColor,'--ws-font':siteFontFamilies[site.font]||siteFontFamilies.editorial};
  const previewNavigation=event=>{
    const link=event.target.closest('a[href^="#"]');
    if(!link)return;
    setMenu(false);setDockMenu(false);
    if(!preview)return;
    event.preventDefault();
    const frame=event.currentTarget.closest('.wse-preview-frame');
    const target=event.currentTarget.querySelector(link.getAttribute('href'));
    if(frame&&target)frame.scrollTo({top:target.getBoundingClientRect().top-frame.getBoundingClientRect().top+frame.scrollTop-(target.id==='inicio'?0:45),behavior:'smooth'});
  };
  const sections={
    welcome:site.welcome&&<section className="ws-section ws-welcome-section" id="boas-vindas">
      <div className="ws-inner ws-welcome-grid"><div><p className="ws-kicker">UMA CELEBRAÇÃO ESPECIAL</p><h2>Sejam bem-vindos</h2></div>
        <p className="ws-prose">{site.welcome}</p></div></section>,
    story:site.story&&<section className="ws-section ws-story" id="historia"><div className="ws-inner ws-story-grid">
      <div className="ws-story-art">{gallery[0]?<img src={gallery[0].url} alt={gallery[0].caption||'Foto do casal'}/>:
        <div className="ws-story-monogram"><Heart size={23}/><span>{site.names}</span></div>}</div>
      <div><p className="ws-kicker">SOBRE NÓS</p><h2>Nossa história</h2><p className="ws-prose">{site.story}</p></div>
    </div></section>,
    countdown:site.showCountdown&&site.date&&<section className="ws-count" id="contagem"><div className="ws-inner">
      <p className="ws-kicker">FALTA POUCO</p><h2>Até o grande dia</h2><Countdown date={site.date}/></div></section>,
    events:site.events?.length>0&&<section className="ws-section" id="evento"><div className="ws-inner">
      <p className="ws-kicker">PROGRAMAÇÃO</p><h2>O evento</h2>
      <div className="ws-event-grid">{site.events.map((event,i)=><article className="ws-event" key={i}>
        <span className="ws-event-number">{String(i+1).padStart(2,'0')}</span><h3>{event.title}</h3>
        {event.date&&<p><CalendarDays size={17}/>{dateLabel(event.date)}</p>}
        {event.time&&<p><Clock3 size={17}/>{event.time}</p>}
        {(event.venue||event.address)&&<p><MapPin size={17}/><span>{[event.venue,event.address].filter(Boolean).join(' · ')}</span></p>}
        {mapLink(event)&&<a className="ws-outline" href={mapLink(event)} target="_blank" rel="noopener noreferrer"><Navigation size={15}/>Como chegar</a>}
      </article>)}</div></div></section>,
    gallery:gallery.length>0&&<section className="ws-section ws-gallery-section" id="fotos"><div className="ws-inner">
      <p className="ws-kicker">MEMÓRIAS</p><h2>Galeria de fotos</h2>
      <PhotoCarousel items={gallery} onOpen={setLightbox} autoplay={site.galleryAutoplay}/></div></section>,
    dressCode:site.dressCode&&<section className="ws-section ws-detail" id="traje"><div className="ws-inner">
      <p className="ws-kicker">ORIENTAÇÕES</p><h2>Traje</h2><p className="ws-prose">{site.dressCode}</p></div></section>,
    travel:site.travel&&<section className="ws-section" id="viagem"><div className="ws-inner">
      <p className="ws-kicker">PARA OS CONVIDADOS</p><h2>Hospedagem e transporte</h2><p className="ws-prose">{site.travel}</p></div></section>,
    gifts:(gifts.length>0||https(site.giftsUrl))&&<section className="ws-section ws-detail" id="presentes"><div className="ws-inner">
      <p className="ws-kicker">CARINHO</p><h2>Lista de presentes</h2>
      {gifts.length>0&&<div className="ws-gifts">{gifts.map((gift,i)=>{
        const image=gift.imageId&&mediaUrl(gift.imageId),link=https(gift.url);
        return <article className="ws-gift-card" key={i}>
          {image?<img src={image} alt={gift.name} loading="lazy"/>:<div className="ws-gift-placeholder"><Gift size={32}/></div>}
          <div><h3>{gift.name}</h3>{gift.description&&<p>{gift.description}</p>}
            {gift.price!==''&&gift.price!=null&&<strong>{money(gift.price)}</strong>}
            {link&&<a className="ws-outline" href={link} target="_blank" rel="noopener noreferrer"><Gift size={15}/>Ver presente</a>}</div>
        </article>;
      })}</div>}
      {https(site.giftsUrl)&&<a className="ws-cta ws-external-gifts" href={https(site.giftsUrl)} target="_blank" rel="noopener noreferrer"><Gift size={17}/>Acessar lista externa</a>}</div></section>,
    faq:site.faq?.length>0&&<section className="ws-section" id="duvidas"><div className="ws-inner">
      <p className="ws-kicker">INFORMAÇÕES</p><h2>Perguntas frequentes</h2>
      {site.faq.map((item,i)=><details className="ws-faq" key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></section>,
    sections:site.sections?.length>0&&<div>{site.sections.filter(s=>s.title&&s.body).map((section,i)=><section className="ws-section" key={i}>
      <div className="ws-inner"><h2>{section.title}</h2><p className="ws-prose">{section.body}</p></div></section>)}</div>,
    rsvp:site.showRsvp&&<section className="ws-section ws-rsvp" id="confirmacao"><div className="ws-inner">
      <p className="ws-kicker">RSVP</p><h2>Confirme sua presença</h2>
      <p>Recebeu seu convite? Use o link ou código individual para responder.</p><RsvpAccess site={site} preview={preview}/></div></section>,
  };
  const order=[...new Set([...(site.sectionOrder||[]),...defaultSectionOrder])];
  return <div className={'ws-site ws-theme-'+site.theme+(preview?' ws-preview-site':'')} style={style} onClick={previewNavigation}>
    <div className={'ws-stage '+(photoOverlay?'ws-stage-photo ':'')+(light?'ws-stage-light ':'')+(split?'ws-stage-split':'')}>
      <nav className="ws-nav" aria-label="Navegação do casamento">
        <a href="#inicio" className="ws-monogram"><span><Heart size={17}/></span>{site.names}</a>
        <button className="ws-menu-toggle" aria-label={menu?'Fechar menu':'Abrir menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
        <div className={'ws-nav-links '+(menu?'open':'')}>{nav.map(([id,label])=><a key={id} href={'#'+id}>{label}</a>)}</div>
      </nav>
      <header id="inicio" className={'ws-hero ws-hero-'+(split?'split':site.heroLayout==='left'?'left':'center')}>
        {cover&&<CoverSlides slides={slides} position={(site.coverAlign||'center')+' '+(site.coverPosition||'center')}
          enabled={Boolean(site.coverSlideshow&&coverStyle==='photo')}/>}
        {photoOverlay&&<div className="ws-cover-shade" style={{'--ws-shade':Math.max(0,Math.min(80,Number(site.coverOpacity)||0))/100}}/>}
        <div className="ws-hero-copy">
          <p className="ws-kicker">CELEBRAÇÃO DE CASAMENTO</p><h1>{site.names||'Nosso casamento'}</h1>
          {site.date&&<p className="ws-hero-date"><span/>{dateLabel(site.date)}<span/></p>}
          {site.showRsvp&&<a className="ws-cta" href="#confirmacao"><Heart size={16}/>Confirmar presença</a>}
        </div>
        <a href="#conteudo" className="ws-scroll" aria-label="Explorar o site"><ArrowDown size={17}/></a>
      </header>
    </div>
    <nav className="ws-dock ws-nav" aria-label="Seções do site">
      <a href="#inicio" className="ws-dock-name">{site.names}</a>
      <button className="ws-menu-toggle" aria-label={dockMenu?'Fechar menu':'Abrir menu'} aria-expanded={dockMenu}
        onClick={()=>setDockMenu(!dockMenu)}>{dockMenu?<X/>:<Menu/>}</button>
      <div className={'ws-nav-links '+(dockMenu?'open':'')}>{nav.map(([id,label])=><a key={id} href={'#'+id}>{label}</a>)}</div>
    </nav>
    <div id="conteudo">{order.map(key=>sections[key]&&<React.Fragment key={key}>{sections[key]}</React.Fragment>)}</div>
    <footer className="ws-footer"><Heart size={16}/><span>{site.names}</span><small>Com carinho, Laço</small></footer>
    {lightbox!==null&&gallery[lightbox]&&<GalleryLightbox items={gallery} index={lightbox} onIndex={setLightbox} onClose={()=>setLightbox(null)}/>}
  </div>;
}

export function PublicWeddingSite({slug}){
  const [site,setSite]=useState(null),[error,setError]=useState(''),[token,setToken]=useState(''),[checking,setChecking]=useState(true);
  useEffect(()=>{
    let active=true;
    const invite=new URLSearchParams(window.location.search).get('convite');
    const load=async()=>{
      try{
        const response=await publicApiFetch('/wedding-sites/'+encodeURIComponent(slug));
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Site não encontrado.');
        if(active)setSite(data);
        if(invite){
          const resolved=await publicApiFetch('/wedding-sites/'+encodeURIComponent(slug)+'/resolve',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:invite}),
          });
          const result=await resolved.json();
          if(!resolved.ok)throw Error(result.error||'Convite inválido.');
          if(active)setToken(result.token);
        }
      }catch(reason){if(active)setError(reason.message)}finally{if(active)setChecking(false)}
    };
    load();return ()=>{active=false};
  },[slug]);
  useEffect(()=>{if(site)document.title=site.names+' — Casamento'},[site]);
  if(checking)return <main className="ws-status">Carregando site…</main>;
  if(!site)return <main className="ws-status" role="alert">{error||'Site indisponível.'}</main>;
  if(token)return <><a className="ws-back-link" href={'/casamento/'+encodeURIComponent(slug)}>← Voltar ao site do casamento</a><RsvpPage token={token}/></>;
  return <>{error&&<p className="ws-status" role="alert">{error}</p>}
    <WeddingSiteView site={site} mediaUrl={id=>apiUrl('/wedding-sites/'+encodeURIComponent(slug)+'/media/'+encodeURIComponent(id))}/></>;
}
