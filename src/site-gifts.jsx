import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Check,Copy,Gift,Minus,Plus,ShoppingBag,Trash2,X} from 'lucide-react';
import {pixPayload} from './pix.js';

const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const centsOf=gift=>Math.round(Number(gift.price)*100)||0;
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}};

function CartDialog({items,change,close,pix,preview}){
  const dialog=useRef(null),[qr,setQr]=useState(''),[copyState,setCopyState]=useState('');
  const total=items.reduce((sum,item)=>sum+item.cents*item.quantity,0);
  const payload=pixPayload(pix,total);
  useEffect(()=>{const element=dialog.current;element.showModal();return ()=>element.close()},[]);
  useEffect(()=>{
    let active=true;setQr('');
    if(payload&&!preview)import('qrcode').then(module=>module.default.toDataURL(payload,{width:240,margin:2,errorCorrectionLevel:'M'}))
      .then(url=>{if(active)setQr(url)}).catch(()=>{});
    return ()=>{active=false};
  },[payload,preview]);
  const copy=async()=>{
    try{await navigator.clipboard.writeText(payload);setCopyState('Código copiado.')}
    catch{setCopyState('Não foi possível copiar. Selecione o código abaixo.')}
  };
  return <dialog className="ws-cart-dialog" ref={dialog} onCancel={e=>{e.preventDefault();close()}}>
    <header><div><p className="ws-kicker">PRESENTES</p><h2>Seu carrinho</h2></div><button onClick={close} aria-label="Fechar carrinho"><X size={20}/></button></header>
    {!items.length?<p>Seu carrinho está vazio.</p>:<>
      <div className="ws-cart-items">{items.map(item=><div key={item.index}>
        <span><strong>{item.name}</strong><small>{money(item.cents)} cada</small></span>
        <div className="ws-cart-quantity"><button onClick={()=>change(item.index,-1)} aria-label={'Diminuir '+item.name}><Minus size={15}/></button>
          <span>{item.quantity}</span><button disabled={item.quantity>=20} onClick={()=>change(item.index,1)} aria-label={'Aumentar '+item.name}><Plus size={15}/></button>
          <button onClick={()=>change(item.index,-item.quantity)} aria-label={'Remover '+item.name}><Trash2 size={15}/></button></div>
      </div>)}</div>
      <p className="ws-cart-total"><strong>Total</strong><strong>{money(total)}</strong></p>
      {payload?<div className="ws-pix-panel">
        <h3>Pagamento por Pix</h3><p>Confira o recebedor no aplicativo do seu banco antes de pagar.</p>
        {preview?<p>Prévia do Pix. O QR Code fica disponível no site publicado.</p>:<>
          {qr&&<img src={qr} alt="QR Code Pix"/>}
          <p>Chave Pix · {pix.key}</p>
          <button className="ws-cta" onClick={copy}><Copy size={16}/>Copiar Pix</button>
          <textarea readOnly value={payload} aria-label="Código Pix copia e cola" onFocus={e=>e.target.select()}/>
          {copyState&&<p role="status"><Check size={15}/> {copyState}</p>}
        </>}
        <small>O pagamento é feito no seu banco. O Laço não confirma o recebimento automaticamente.</small>
      </div>:<p>O Pix ainda não foi configurado para este site.</p>}
    </>}
  </dialog>;
}

export function SiteGifts({gifts=[],pix={},externalUrl,mediaUrl,preview=false}){
  const [cart,setCart]=useState({}),[open,setOpen]=useState(false);
  const items=useMemo(()=>Object.entries(cart).flatMap(([key,quantity])=>{
    const index=Number(key),gift=gifts[index],cents=gift?centsOf(gift):0;
    return gift&&cents>0&&quantity>0?[{index,name:gift.name,cents,quantity}]:[];
  }),[cart,gifts]);
  const count=items.reduce((sum,item)=>sum+item.quantity,0);
  const change=(index,offset)=>setCart(previous=>{
    const next={...previous},quantity=Math.min(20,(next[index]||0)+offset);
    if(quantity<=0)delete next[index];else next[index]=quantity;
    return next;
  });
  return <div>
    {pix.enabled&&count>0&&<button className="ws-cta ws-cart-trigger" onClick={()=>setOpen(true)}><ShoppingBag size={16}/>Carrinho ({count})</button>}
    <div className="ws-gifts">{gifts.map((gift,index)=>{
      const image=gift.imageId&&mediaUrl(gift.imageId),link=https(gift.url),cents=centsOf(gift);
      return <article className="ws-gift-card" key={index}>
        {image?<img src={image} alt={gift.name} loading="lazy"/>:<div className="ws-gift-placeholder"><Gift size={32}/></div>}
        <div><small>{gift.kind==='physical'?'Presente físico':'Presente simbólico'}</small>
          <h3>{gift.name}</h3>{gift.description&&<p>{gift.description}</p>}
          {cents>0&&<strong>{money(cents)}</strong>}
          {pix.enabled&&cents>0&&<button className="ws-outline" onClick={()=>{change(index,1);setOpen(true)}}><Plus size={15}/>Adicionar ao carrinho</button>}
          {link&&<a className="ws-outline" href={link} target="_blank" rel="noopener noreferrer"><Gift size={15}/>Ver presente</a>}
        </div>
      </article>;
    })}</div>
    {https(externalUrl)&&<a className="ws-cta ws-external-gifts" href={https(externalUrl)} target="_blank" rel="noopener noreferrer"><Gift size={17}/>Acessar lista externa</a>}
    {open&&<CartDialog items={items} change={change} close={()=>setOpen(false)} pix={pix} preview={preview}/>}
  </div>;
}
