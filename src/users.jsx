import React, { useEffect, useState } from 'react';
import { Eye, KeyRound, Plus, ShieldCheck, UserRound, Users, X } from 'lucide-react';
import { api } from './api.js';
import './users.css';

const roles = [
  { id: 'admin', label: 'Administrador', description: 'Acesso completo e gestão de contas.', icon: ShieldCheck },
  { id: 'organizer', label: 'Organizador', description: 'Pode consultar e editar o planejamento.', icon: UserRound },
  { id: 'viewer', label: 'Visualizador', description: 'Pode consultar o planejamento sem editar.', icon: Eye },
];
const roleLabel = id => roles.find(role => role.id === id)?.label || id;

export function UsersPage({ currentUser, notify }) {
  const [users,setUsers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [creating,setCreating]=useState(false);
  const [busy,setBusy]=useState(false);
  const [draft,setDraft]=useState({name:'',email:'',password:'',role:'organizer'});
  const [nameEdits,setNameEdits]=useState({});
  const [resetId,setResetId]=useState(null);
  const [newPassword,setNewPassword]=useState('');

  const load=async()=>{
    setLoading(true);
    try{setUsers(await api('/users'));setError('')}
    catch(reason){setError(reason.message);}
    finally{setLoading(false)}
  };
  useEffect(()=>{load()},[]);

  const create=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      await api('/users',{method:'POST',body:JSON.stringify(draft)});
      setDraft({name:'',email:'',password:'',role:'organizer'});setCreating(false);notify('Conta criada');await load();
    }catch(reason){setError(reason.message);notify(reason.message)}
    finally{setBusy(false)}
  };

  const update=async(id,patch)=>{
    setError('');
    try{await api(`/users/${id}`,{method:'PATCH',body:JSON.stringify(patch)});notify('Acesso atualizado');await load()}
    catch(reason){setError(reason.message);notify(reason.message);await load()}
  };

  const resetPassword=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{await api(`/users/${resetId}/password`,{method:'POST',body:JSON.stringify({password:newPassword})});setResetId(null);setNewPassword('');notify('Senha redefinida. As sessões anteriores foram encerradas.')}
    catch(reason){setError(reason.message);notify(reason.message)}
    finally{setBusy(false)}
  };

  const activeAdmins=users.filter(user=>user.active&&user.role==='admin').length;
  return <section className="users-page">
    <header className="users-heading"><div><p className="eyebrow">ACESSO DO ESPAÇO</p><h1>Usuários e <em>perfis</em></h1><p>Escolha quem pode editar o planejamento e quem pode apenas consultar.</p></div><button className="primary" onClick={()=>setCreating(!creating)}><Plus size={16}/>{creating?'Fechar':'Adicionar pessoa'}</button></header>
    <div className="user-role-grid">{roles.map(({id,label,description,icon:Icon})=><article key={id}><span><Icon size={18}/></span><div><strong>{label}</strong><small>{description}</small></div><b>{users.filter(user=>user.role===id&&user.active).length}</b></article>)}</div>
    {creating&&<form className="user-create-card" onSubmit={create}><div><p className="eyebrow">NOVA CONTA</p><h2>Adicionar pessoa ao espaço</h2></div><div className="user-create-fields"><label>Nome<input value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})} maxLength={100} required/></label><label>E-mail<input type="email" value={draft.email} onChange={event=>setDraft({...draft,email:event.target.value})} required/></label><label>Senha inicial<input type="password" value={draft.password} onChange={event=>setDraft({...draft,password:event.target.value})} minLength={12} maxLength={128} autoComplete="new-password" required/><small>Mínimo de 12 caracteres.</small></label><label>Perfil<select value={draft.role} onChange={event=>setDraft({...draft,role:event.target.value})}>{roles.map(role=><option value={role.id} key={role.id}>{role.label}</option>)}</select></label><button className="primary" disabled={busy}><Plus size={15}/>{busy?'Criando…':'Criar conta'}</button></div></form>}
    {error&&<p className="auth-message user-error" role="alert">{error}</p>}
    <section className="user-list-card"><header><div><h2>Contas cadastradas</h2><span>{users.length} {users.length===1?'pessoa':'pessoas'} · {activeAdmins} administrador{activeAdmins===1?'':'es'} ativo{activeAdmins===1?'':'s'}</span></div><button className="user-refresh" onClick={load} disabled={loading}>Atualizar</button></header>
      {loading?<div className="users-empty">Carregando contas…</div>:users.length?users.map(user=><article className={`user-row ${user.active?'':'inactive'}`} key={user.id}>
        <div className="user-avatar"><UserRound size={18}/></div>
        <div className="user-identity"><input className="user-name-input" aria-label={`Nome de ${user.email}`} value={nameEdits[user.id]??user.name??''} placeholder={user.email.split('@')[0]} maxLength={100} onChange={event=>setNameEdits({...nameEdits,[user.id]:event.target.value})} onBlur={()=>{const name=(nameEdits[user.id]??user.name??'').trim();if(name&&name!==user.name)update(user.id,{name});}}/><span>{user.email}</span><small>{Number(user.id)===Number(currentUser?.id)?'Sua conta · ':''}{user.active?'Acesso ativo':'Acesso desativado'}</small></div>
        <label className="user-role-field"><span>Perfil</span><select value={user.role} disabled={Number(user.id)===Number(currentUser?.id)} onChange={event=>update(user.id,{role:event.target.value})}>{roles.map(role=><option value={role.id} key={role.id}>{role.label}</option>)}</select></label>
        <div className="user-actions">{Number(user.id)!==Number(currentUser?.id)&&<><button className="user-password-button" onClick={()=>{setResetId(resetId===user.id?null:user.id);setNewPassword('')}}><KeyRound size={14}/>Redefinir senha</button><button className={`user-access-button ${user.active?'disable':'enable'}`} onClick={()=>update(user.id,{active:!user.active})}>{user.active?'Desativar acesso':'Reativar acesso'}</button></>}</div>
        {resetId===user.id&&<form className="user-reset-form" onSubmit={resetPassword}><label>Nova senha<input type="password" value={newPassword} onChange={event=>setNewPassword(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required/></label><button className="primary" disabled={busy}>{busy?'Salvando…':'Redefinir'}</button><button type="button" className="user-cancel" onClick={()=>setResetId(null)} aria-label="Cancelar"><X size={16}/></button></form>}
      </article>):<div className="users-empty"><Users size={20}/><span>Nenhuma conta cadastrada.</span></div>}
    </section>
  </section>;
}
