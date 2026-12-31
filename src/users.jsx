import React, { useEffect, useState } from 'react';
import { Heart, KeyRound, Pencil, Plus, Trash2, UserRound, Users, X } from 'lucide-react';
import { api } from './api.js';
import './users.css';

const typeNames={couple:'Noivos',staff:'Staff / organização'};

function AccessDialog({kind,record,currentUser,initialType='staff',onClose,onSaved}){
  const [type,setType]=useState(record?.organizerType||initialType);
  const [email,setEmail]=useState(''),[active,setActive]=useState(record?.active??true);
  const [currentPassword,setCurrentPassword]=useState(''),[password,setPassword]=useState('');
  const [link,setLink]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const own=Number(record?.id)===Number(currentUser.id);
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      if(kind==='invite'){
        const {token}=await api('/invites',{method:'POST',body:JSON.stringify({email,organizerType:type})});
        const url=new URL(window.location.origin+window.location.pathname);url.searchParams.set('convite',token);
        setLink(url.toString());onSaved(false);
      }else if(kind==='password'){
        await api('/auth/password',{method:'POST',body:JSON.stringify({currentPassword,password})});onSaved();onClose();
      }else{
        const patch={active};
        if(type!==record.organizerType)patch.organizerType=type;
        await api('/organizers/'+record.id,{method:'PATCH',body:JSON.stringify(patch)});onSaved();onClose();
      }
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}>
    <section className="modal access-modal" role="dialog" aria-modal="true" aria-labelledby="organizer-dialog-title">
      <button className="modal-close" onClick={onClose} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">ACESSO DO ESPAÇO</p>
      <h2 id="organizer-dialog-title">{kind==='invite'?'Convidar organizador':kind==='password'?'Alterar minha senha':'Editar organizador'}</h2>
      {link?<><p>Compartilhe o link privado com a pessoa convidada. Ele expira em 7 dias.</p>
        <label className="field"><span>Link do convite</span><input value={link} readOnly onFocus={e=>e.target.select()}/></label>
        <div className="access-form-actions"><button className="access-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link)}catch{setError('Selecione e copie o link acima.')}}}>Copiar link</button><button className="primary" onClick={onClose}>Concluir</button></div></>:
      <form onSubmit={submit}>
        {kind==='password'?<>
          <label className="field"><span>Senha atual</span><input type="password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required/></label>
          <label className="field"><span>Nova senha</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} required/><small>Mínimo de 12 caracteres.</small></label>
        </>:<>
          {kind==='invite'?<label className="field"><span>E-mail da pessoa</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>:<p>{record.name} · {record.email}</p>}
          <label className="field"><span>Tipo de organizador</span><select value={type} onChange={e=>setType(e.target.value)}>
            {Object.entries(typeNames).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select><small>{type==='couple'?'Pode gerenciar o planejamento e os acessos.':'Pode editar o planejamento do casamento.'}</small></label>
          {kind==='edit'&&<label className="access-check"><input type="checkbox" checked={active} disabled={own} onChange={e=>setActive(e.target.checked)}/>Acesso ativo</label>}
        </>}
        <div className="access-form-actions"><button type="button" className="access-secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy?'Salvando…':kind==='invite'?'Gerar convite':'Salvar'}</button></div>
      </form>}
      {error&&<p className="auth-message" role="alert">{error}</p>}
    </section>
  </div>;
}

export function UsersPage({currentUser,notify,initialInvite=false}){
  const [organizers,setOrganizers]=useState([]),[invites,setInvites]=useState([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  const [editor,setEditor]=useState(()=>initialInvite?{kind:'invite',initialType:'couple'}:null);
  const load=async()=>{
    try{const [people,pending]=await Promise.all([api('/organizers'),api('/invites')]);setOrganizers(people);setInvites(pending);setError('')}
    catch(reason){setError(reason.message)}finally{setLoading(false)}
  };
  useEffect(()=>{load()},[]);
  const changed=(showMessage=true)=>{
    if(showMessage)notify('Acesso atualizado');
    window.dispatchEvent(new Event('laco:profile-updated'));load();
  };
  const remove=async(kind,record)=>{
    if(!window.confirm(kind==='invite'?'Revogar este convite?':'Remover o acesso de '+record.name+' a este espaço?'))return;
    try{await api((kind==='invite'?'/invites/':'/organizers/')+record.id,{method:'DELETE'});changed()}
    catch(reason){setError(reason.message)}
  };
  return <section className="users-page">
    <header className="users-heading"><div><p className="eyebrow">ACESSO DO ESPAÇO</p><h1>Organizadores</h1><p>Defina quem pode acessar o espaço do casamento.</p></div>
      <button className="primary" onClick={()=>setEditor({kind:'invite'})}><Plus size={16}/>Convidar organizador</button></header>
    {error&&<p className="auth-message user-error" role="alert">{error}</p>}
    <section className="user-list-card"><header><div><h2>Organizadores cadastrados</h2><span>Noivos e equipe de organização com acesso ao espaço.</span></div><button className="access-secondary" onClick={load}>Atualizar</button></header>
      {loading?<div className="users-empty">Carregando…</div>:organizers.map(person=>{
        const own=Number(person.id)===Number(currentUser.id),Icon=person.organizerType==='couple'?Heart:UserRound;
        return <article className="access-row" key={person.id}><div className="user-avatar"><Icon size={18}/></div>
          <div className="access-identity"><strong>{person.name} {own&&<small>Você</small>}</strong><span>{person.email}</span><span>{typeNames[person.organizerType]} · {person.active?'Ativo':'Desativado'}</span></div>
          <div className="access-actions"><button onClick={()=>setEditor({kind:'edit',record:person})}><Pencil size={14}/>Editar</button>
            {own&&<button onClick={()=>setEditor({kind:'password',record:person})}><KeyRound size={14}/>Minha senha</button>}
            <button className="danger-action" disabled={own} onClick={()=>remove('organizer',person)}><Trash2 size={14}/>Remover acesso</button></div></article>;
      })}
    </section>
    {invites.length>0&&<section className="user-list-card"><header><h2>Convites pendentes</h2></header>{invites.map(invite=><article className="access-row" key={invite.id}>
      <div className="user-avatar"><Users size={18}/></div><div className="access-identity"><strong>{invite.email}</strong><span>{typeNames[invite.organizerType]} · Expira em {new Date(invite.expiresAt).toLocaleDateString('pt-BR')}</span></div>
      <button className="access-secondary" onClick={()=>remove('invite',invite)}>Revogar</button></article>)}</section>}
    {editor&&<AccessDialog key={editor.kind+':'+(editor.record?.id||'new')} {...editor} currentUser={currentUser} onClose={()=>setEditor(null)} onSaved={changed}/>}
  </section>;
}
