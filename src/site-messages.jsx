import React,{useEffect,useState} from 'react';
import {MessageCircle,Send} from 'lucide-react';
import {publicApiFetch} from './api.js';

export function SiteMessages({slug,preview=false,messages=[]}){
  const [rows,setRows]=useState([]),[author,setAuthor]=useState(''),[body,setBody]=useState('');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
  useEffect(()=>{
    if(preview||!slug)return;
    let active=true;
    publicApiFetch('/wedding-sites/'+encodeURIComponent(slug)+'/messages').then(async response=>{
      const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível carregar os recados.');
      if(active)setRows(data);
    }).catch(reason=>{if(active)setError(reason.message)});
    return ()=>{active=false};
  },[slug,preview]);
  const submit=async e=>{
    e.preventDefault();setError('');setNotice('');
    if(preview){setNotice('O envio de recados fica disponível no site publicado.');return}
    setBusy(true);
    try{
      const response=await publicApiFetch('/wedding-sites/'+encodeURIComponent(slug)+'/messages',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({author,body})});
      const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível enviar o recado.');
      setAuthor('');setBody('');setNotice('Recado enviado! Ele aparecerá após a aprovação do casal.');
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  const visible=preview?messages:rows;
  return <section className="ws-section ws-messages" id="recados"><div className="ws-inner">
    <p className="ws-kicker">LIVRO DE MENSAGENS</p><h2>Deixe um recado</h2>
    <p>Compartilhe uma mensagem com o casal.</p>
    <form className="ws-message-form" onSubmit={submit}>
      <label>Seu nome<input required maxLength={80} value={author} onChange={e=>setAuthor(e.target.value)} placeholder="Como podemos chamar você?"/></label>
      <label>Seu recado<textarea required maxLength={1000} rows={4} value={body} onChange={e=>setBody(e.target.value)} placeholder="Escreva sua mensagem"/></label>
      <button className="ws-cta" disabled={busy}><Send size={16}/>{busy?'Enviando…':'Enviar recado'}</button>
      {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    </form>
    {visible.length>0&&<div className="ws-message-list"><h3>Recados recebidos</h3>{visible.map((message,index)=><article key={message.id||index}>
      <MessageCircle size={18}/><div><strong>{message.author}</strong><p>{message.body}</p></div>
    </article>)}</div>}
  </div></section>;
}
