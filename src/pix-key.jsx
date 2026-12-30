import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function PixKeyCopy({value}){
  const [state,setState]=useState('');
  if(!value)return null;
  const copy=async()=>{
    try{
      await navigator.clipboard.writeText(value);
      setState('copied');
    }catch{
      setState('manual');
    }
  };
  return <div className="pix-key-copy">
    <button type="button" onClick={copy}>{state==='copied'?<Check size={14}/>:<Copy size={14}/>} {state==='copied'?'Copiada':'Copiar chave Pix'}</button>
    {state==='manual'&&<label>Copie a chave abaixo<input readOnly value={value} onFocus={e=>e.target.select()}/></label>}
    <span className="sr-only" aria-live="polite">{state==='copied'?'Chave Pix copiada.':state==='manual'?'Selecione a chave para copiar.':''}</span>
  </div>;
}
