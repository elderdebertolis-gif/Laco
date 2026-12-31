import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {Check,Copy,Gift,Heart,Minus,Plus,QrCode,ShoppingBag,ShieldCheck,Trash2,X} from 'lucide-react';
import {pixPayload} from './pix.js';

const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const centsOf=gift=>Math.round(Number(gift.price)*100)||0;
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}};

function PixDetails({pix,cents,preview=false}){
  const [qr,setQr]=useState(''),[qrError,setQrError]=useState(false),[copyState,setCopyState]=useState(null);
  const [codeOpen,setCodeOpen]=useState(false);
  const payload=pixPayload(pix,cents);
  useEffect(()=>{
    let active=true;setQr('');setQrError(false);setCopyState(null);
    if(payload)import('qrcode').then(module=>(module.default||module).toDataURL(payload,{width:360,margin:4,errorCorrectionLevel:'M'}))
      .then(url=>{if(active)setQr(url)}).catch(()=>{if(active)setQrError(true)});
    return ()=>{active=false};
  },[payload]);
  const copy=async(value,label)=>{
    try{await navigator.clipboard.writeText(value);setCopyState({ok:true,text:label+' copiado.'})}
    catch{setCodeOpen(true);setCopyState({ok:false,text:'Não foi possível copiar automaticamente. Selecione o texto para copiar.'})}
  };
  if(!payload)return <p className="ws-pix-unavailable">Configure a chave Pix, o nome e a cidade do recebedor para exibir o QR Code.</p>;
  return <div className="ws-pix-panel">
    <div className="ws-pix-content">
      <figure className="ws-pix-qr">
        <div className="ws-pix-qr-frame">
          {qr?<img src={qr} alt="QR Code Pix"/>:qrError?<span role="alert">QR Code indisponível</span>:<span role="status">Gerando QR Code…</span>}
        </div>
        <figcaption><QrCode size={16}/>Escaneie com o app do banco</figcaption>
      </figure>
      <div className="ws-pix-info">
        <div className="ws-pix-recipient"><span>Recebedor</span><strong>{pix.recipient}</strong></div>
        <div className="ws-pix-key"><label>Chave Pix<input readOnly value={pix.key} onFocus={e=>e.target.select()}/></label>
          <button onClick={()=>copy(pix.key,'Chave Pix')} aria-label="Copiar chave Pix" title="Copiar chave Pix"><Copy size={17}/></button>
        </div>
        <p className="ws-pix-instruction">{cents===undefined?'No banco, informe o valor que deseja presentear.':'Valor do presente '+money(cents)+'.'}</p>
        <button className="ws-cta ws-pix-copy" onClick={()=>copy(payload,'Código Pix')}>
          {copyState?.ok?<Check size={17}/>:<Copy size={17}/>}Copiar Pix copia e cola
        </button>
        <details className="ws-pix-code" open={codeOpen} onToggle={e=>setCodeOpen(e.currentTarget.open)}>
          <summary>Ver código Pix</summary>
          <textarea readOnly value={payload} aria-label="Código Pix copia e cola" onFocus={e=>e.target.select()}/>
        </details>
        {copyState&&<p className="ws-pix-feedback" role="status">{copyState.text}</p>}
      </div>
    </div>
    <p className="ws-pix-note"><ShieldCheck size={17}/><span>Confira o nome do recebedor no banco antes de pagar. O Laço não confirma o pagamento automaticamente.</span></p>
    {preview&&<small className="ws-pix-preview">Prévia com os dados Pix configurados.</small>}
  </div>;
}
function PixDialog({pix,close,preview}){
  const dialog=useRef(null),title=useId();
  useEffect(()=>{const element=dialog.current;element.showModal();return ()=>element.close()},[]);
  return <dialog className="ws-cart-dialog ws-pix-dialog" ref={dialog} aria-labelledby={title} onCancel={e=>{e.preventDefault();close()}}>
    <header><div className="ws-pix-heading"><span className="ws-pix-icon"><Heart size={22}/></span>
      <div><p className="ws-kicker">PRESENTE PARA O CASAL</p><h2 id={title}>Presentear com Pix</h2></div></div>
      <button onClick={close} aria-label="Fechar Pix"><X size={20}/></button></header>
    <p className="ws-pix-intro">Seu carinho faz parte da nossa celebração.</p>
    <PixDetails pix={pix} preview={preview}/>
  </dialog>;
}
function CartDialog({items,change,close,pix,preview}){
  const dialog=useRef(null);
  const total=items.reduce((sum,item)=>sum+item.cents*item.quantity,0);
  useEffect(()=>{const element=dialog.current;element.showModal();return ()=>element.close()},[]);
  return <dialog className="ws-cart-dialog ws-cart-checkout" ref={dialog} onCancel={e=>{e.preventDefault();close()}}>
    <header><div><p className="ws-kicker">PRESENTES</p><h2>Seu carrinho</h2></div><button onClick={close} aria-label="Fechar carrinho"><X size={20}/></button></header>
    {!items.length?<p>Seu carrinho está vazio.</p>:<>
      <div className="ws-cart-items">{items.map(item=><div key={item.index}>
        <span><strong>{item.name}</strong><small>{money(item.cents)} cada</small></span>
        <div className="ws-cart-quantity"><button onClick={()=>change(item.index,-1)} aria-label={'Diminuir '+item.name}><Minus size={15}/></button>
          <span>{item.quantity}</span><button disabled={item.quantity>=20} onClick={()=>change(item.index,1)} aria-label={'Aumentar '+item.name}><Plus size={15}/></button>
          <button onClick={()=>change(item.index,-item.quantity)} aria-label={'Remover '+item.name}><Trash2 size={15}/></button></div>
      </div>)}</div>
      <p className="ws-cart-total"><strong>Total</strong><strong>{money(total)}</strong></p>
      <h3>Pagamento por Pix</h3><PixDetails pix={pix} cents={total} preview={preview}/>
    </>}
  </dialog>;
}

export function SiteGifts({gifts=[],pix={},externalUrl,mediaUrl,preview=false}){
  const [cart,setCart]=useState({}),[open,setOpen]=useState(false),[pixOpen,setPixOpen]=useState(false);
  const externalLink=https(externalUrl);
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
    {(pix.enabled||externalLink)&&<div className="ws-gift-options">
      {pix.enabled&&<p>Se preferir, você pode presentear o casal com um valor livre.</p>}
      <div className="ws-gift-actions">
        {externalLink&&<a className="ws-cta" href={externalLink} target="_blank" rel="noopener noreferrer"><Gift size={18}/>Acessar lista externa</a>}
        {pix.enabled&&<button className="ws-cta" onClick={()=>setPixOpen(true)}><QrCode size={18}/>Presentear com Pix</button>}
      </div>
    </div>}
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
    {open&&<CartDialog items={items} change={change} close={()=>setOpen(false)} pix={pix} preview={preview}/>}
    {pixOpen&&<PixDialog pix={pix} close={()=>setPixOpen(false)} preview={preview}/>}
  </div>;
}
