import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from './api.js';

export function SpaceEditor({spaceName,couple,onClose,onSaved}){
  const [name,setName]=useState(spaceName||'');
  const [first,setFirst]=useState(couple.firstName||''),[second,setSecond]=useState(couple.secondName||'');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      await api('/space',{method:'PATCH',body:JSON.stringify({spaceName:name,firstName:first,secondName:second})});
      await onSaved();onClose();
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}>
    <section className="modal access-modal" role="dialog" aria-modal="true" aria-labelledby="space-title">
      <button className="modal-close" onClick={onClose} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">CONFIGURAÇÕES</p><h2 id="space-title">Espaço do casamento</h2>
      <form onSubmit={submit}>
        <label className="field"><span>Nome do espaço</span><input value={name} onChange={e=>setName(e.target.value)} maxLength={120} required/></label>
        <label className="field"><span>Nome do primeiro noivo ou noiva</span><input value={first} onChange={e=>setFirst(e.target.value)} maxLength={100}/></label>
        <label className="field"><span>Nome do segundo noivo ou noiva</span><input value={second} onChange={e=>setSecond(e.target.value)} maxLength={100}/>
          <small>Os nomes aparecem na organização das mesas. Não é necessário cadastrá-los como convidados.</small></label>
        {error&&<p className="auth-message" role="alert">{error}</p>}
        <div className="access-form-actions"><button className="access-secondary" type="button" onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy?'Salvando…':'Salvar'}</button></div>
      </form>
    </section>
  </div>;
}
