import React, { useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserRound, Users, X } from 'lucide-react';
import { api } from './api.js';
import './users.css';

const emptyUser={name:'',email:'',password:'',role:'',active:true};
const emptyProfile={name:'',description:'',permissions:[]};

function Editor({kind,record,profiles,catalog,currentUser,onClose,onSave}){
  const isUser=kind==='user', isPassword=kind==='password';
  const [draft,setDraft]=useState(()=>isPassword?{password:'',currentPassword:''}:isUser?
    {...emptyUser,...record,role:record?.role||profiles.find(p=>p.id==='organizer')?.id||profiles[0]?.id||''}:
    {...emptyProfile,...record,permissions:[...(record?.permissions||[])]});
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const change=(key,value)=>setDraft(old=>({...old,[key]:value}));
  const toggle=(permission,checked,related)=>{
    const next=new Set(draft.permissions);
    if(checked){next.add(permission);if(related?.read&&permission===related.write)next.add(related.read)}
    else{next.delete(permission);if(related?.write&&permission===related.read)next.delete(related.write)}
    change('permissions',[...next]);
  };
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{await onSave(draft)}catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  const own=Number(record?.id)===Number(currentUser?.id);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}>
    <section className="modal access-modal" role="dialog" aria-modal="true" aria-labelledby="access-editor-title">
      <button className="modal-close" type="button" onClick={onClose} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">GESTÃO DE ACESSO</p>
      <h2 id="access-editor-title">{isPassword?'Alterar senha':isUser?(record?'Editar usuário':'Criar usuário'):(record?'Editar perfil':'Criar perfil')}</h2>
      <form onSubmit={submit}>
        {isPassword?<>{own&&<label className="field"><span>Senha atual</span><input type="password" autoComplete="current-password" value={draft.currentPassword} onChange={e=>change('currentPassword',e.target.value)} required/></label>}
          <label className="field"><span>Nova senha</span><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={draft.password} onChange={e=>change('password',e.target.value)} required/><small>Mínimo de 12 caracteres.</small></label></>:
        isUser?<><p>{draft.name} · {draft.email}</p>
          <label className="field"><span>Perfil</span><select value={draft.role} onChange={e=>change('role',e.target.value)} required>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          {record&&<label className="access-check"><input type="checkbox" checked={draft.active} disabled={own} onChange={e=>change('active',e.target.checked)}/>Acesso ativo</label>}</>:
        <><label className="field"><span>Nome do perfil</span><input value={draft.name} maxLength={100} onChange={e=>change('name',e.target.value)} required/></label>
          <label className="field"><span>Descrição</span><textarea value={draft.description} maxLength={300} onChange={e=>change('description',e.target.value)} rows={2}/></label>
          <div className="permission-grid"><strong>Permissões</strong><p>Editar inclui consultar. A gestão de acesso permite administrar usuários e perfis.</p>
            <div className="permission-head"><span>Área</span><span>Consultar</span><span>Editar</span></div>
            {catalog.map(item=><div className="permission-row" key={item.id}><span>{item.label}</span>{item.manage?
              <label className="access-check"><input type="checkbox" checked={draft.permissions.includes(item.manage)} onChange={e=>toggle(item.manage,e.target.checked)}/>Gerenciar</label>:
              <><label><input aria-label={'Consultar '+item.label} type="checkbox" checked={draft.permissions.includes(item.read)} onChange={e=>toggle(item.read,e.target.checked,item)}/></label><label><input aria-label={'Editar '+item.label} type="checkbox" checked={draft.permissions.includes(item.write)} onChange={e=>toggle(item.write,e.target.checked,item)}/></label></>}</div>)}
          </div></>}
        {error&&<p className="auth-message" role="alert">{error}</p>}
        <div className="access-form-actions"><button type="button" className="access-secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={busy}>{busy?'Salvando…':'Salvar'}</button></div>
      </form>
    </section>
  </div>;
}

function InviteEditor({profiles,onClose,onCreated}){
  const [email,setEmail]=useState(''),[role,setRole]=useState(profiles.find(p=>p.id==='organizer')?.id||profiles[0]?.id||'');
  const [link,setLink]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('');
    try{
      const {token}=await api('/invites',{method:'POST',body:JSON.stringify({email,role})});
      const url=new URL(window.location.origin+window.location.pathname);url.searchParams.set('convite',token);
      setLink(url.toString());onCreated();
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <div className="modal-backdrop"><section className="modal access-modal" role="dialog" aria-modal="true" aria-label="Convidar organizador">
    <button className="modal-close" onClick={onClose} aria-label="Fechar"><X size={20}/></button>
    <p className="eyebrow">ACESSO DO ESPAÇO</p><h2>Convidar pessoa</h2>
    {link?<><p>Compartilhe este link privado com a pessoa convidada. Ele expira em 7 dias.</p>
      <label className="field"><span>Link do convite</span><input value={link} readOnly onFocus={e=>e.target.select()}/></label>
      <button className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(link)}catch{setError('Selecione e copie o link acima.')}}}>Copiar link</button>
      <button className="access-secondary" onClick={onClose}>Concluir</button></>:
      <form onSubmit={submit}><label className="field"><span>E-mail da pessoa</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      <label className="field"><span>Perfil</span><select value={role} onChange={e=>setRole(e.target.value)}>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button className="primary" disabled={busy}>Gerar convite</button></form>}
    {error&&<p className="auth-message" role="alert">{error}</p>}
  </section></div>;
}

export function UsersPage({currentUser,notify,initialInvite=false}){
  const [tab,setTab]=useState('users'),[users,setUsers]=useState([]),[profiles,setProfiles]=useState([]),[catalog,setCatalog]=useState([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[editor,setEditor]=useState(()=>initialInvite?{kind:'invite'}:null),[invites,setInvites]=useState([]);
  const load=async()=>{
    try{const [accounts,result,pending]=await Promise.all([api('/users'),api('/profiles'),api('/invites')]);setUsers(accounts);setProfiles(result.profiles);setCatalog(result.catalog);setInvites(pending);setError('')}
    catch(reason){setError(reason.message)}
    finally{setLoading(false)}
  };
  useEffect(()=>{load()},[]);
  const changed=async message=>{setEditor(null);notify(message);window.dispatchEvent(new Event('laco:profile-updated'));await load()};
  const save=async draft=>{
    const {kind,record}=editor;
    if(kind==='password'){
      const own=Number(record.id)===Number(currentUser.id);
      await api(own?'/auth/password':'/users/'+record.id+'/password',{method:'POST',body:JSON.stringify(own?{currentPassword:draft.currentPassword,password:draft.password}:{password:draft.password})});
    }else{
      const path=kind==='user'?'/users':'/profiles';
      const body=kind==='user'?{role:draft.role,active:draft.active}:
        {name:draft.name,description:draft.description,permissions:draft.permissions};
      await api(record?path+'/'+record.id:path,{method:record?'PATCH':'POST',body:JSON.stringify(body)});
    }
    await changed(kind==='password'?'Senha alterada':'Alterações salvas');
  };
  const remove=async(kind,record)=>{
    if(!window.confirm('Excluir '+(kind==='user'?'o usuário ':'o perfil ')+record.name+'? Esta ação é definitiva.'))return;
    try{await api((kind==='user'?'/users/':'/profiles/')+record.id,{method:'DELETE'});await changed('Registro excluído')}
    catch(reason){setError(reason.message)}
  };
  const profileName=id=>profiles.find(p=>p.id===id)?.name||id;
  return <section className="users-page">
    <header className="users-heading"><div><p className="eyebrow">ACESSO DO ESPAÇO</p><h1>Usuários e <em>perfis</em></h1><p>Gerencie contas e defina as permissões de cada perfil.</p></div>
      <button className="primary" onClick={()=>setEditor({kind:tab==='users'?'invite':'profile'})} disabled={loading}><Plus size={16}/>{tab==='users'?'Convidar pessoa':'Criar perfil'}</button></header>
    <div className="access-tabs"><button className={tab==='users'?'selected':''} onClick={()=>setTab('users')}><Users size={16}/>Usuários <b>{users.length}</b></button>
      <button className={tab==='profiles'?'selected':''} onClick={()=>setTab('profiles')}><ShieldCheck size={16}/>Perfis e permissões <b>{profiles.length}</b></button></div>
    {error&&<p className="auth-message user-error" role="alert">{error}</p>}
    <section className="user-list-card"><header><div><h2>{tab==='users'?'Usuários cadastrados':'Perfis cadastrados'}</h2><span>{tab==='users'?'Edite os dados, o perfil e o acesso de cada conta.':'Crie perfis e configure o acesso por área.'}</span></div><button className="access-secondary" onClick={load}>Atualizar</button></header>
      {loading?<div className="users-empty">Carregando…</div>:tab==='users'?users.map(user=><article className="access-row" key={user.id}>
        <div className="user-avatar"><UserRound size={18}/></div><div className="access-identity"><strong>{user.name} {Number(user.id)===Number(currentUser.id)&&<small>Você</small>}</strong><span>{user.email}</span><span>{profileName(user.role)} · {user.active?'Ativo':'Desativado'}</span></div>
        <div className="access-actions"><button onClick={()=>setEditor({kind:'user',record:user})}><Pencil size={14}/>Editar</button>
          {Number(user.id)===Number(currentUser.id)&&<button onClick={()=>setEditor({kind:'password',record:user})}><KeyRound size={14}/>Minha senha</button>}
          <button className="danger-action" disabled={Number(user.id)===Number(currentUser.id)} onClick={()=>remove('user',user)}><Trash2 size={14}/>Excluir</button></div>
      </article>):profiles.map(profile=><article className="access-row" key={profile.id}>
        <div className="user-avatar"><ShieldCheck size={18}/></div><div className="access-identity"><strong>{profile.name}</strong><span>{profile.description||'Sem descrição'}</span><span>{profile.userCount} usuário(s) · {profile.permissions.length} permissões</span></div>
        <div className="access-actions"><button onClick={()=>setEditor({kind:'profile',record:profile})}><Pencil size={14}/>Editar</button>
          <button className="danger-action" disabled={profile.userCount>0} title={profile.userCount?'Reatribua os usuários antes de excluir':undefined} onClick={()=>remove('profile',profile)}><Trash2 size={14}/>Excluir</button></div>
      </article>)}
    </section>
    {tab==='users'&&invites.length>0&&<section className="user-list-card"><header><h2>Convites pendentes</h2></header>{invites.map(invite=><article className="access-row" key={invite.id}>
      <div className="access-identity"><strong>{invite.email}</strong><span>{profileName(invite.role)} · Expira em {new Date(invite.expiresAt).toLocaleDateString('pt-BR')}</span></div>
      <button className="danger-action" onClick={async()=>{try{await api('/invites/'+invite.id,{method:'DELETE'});await changed('Convite revogado')}catch(reason){setError(reason.message)}}}>Revogar</button>
    </article>)}</section>}
    {editor?.kind==='invite'?(!loading&&<InviteEditor profiles={profiles} onClose={()=>setEditor(null)} onCreated={load}/>):editor&&<Editor key={editor.kind+':'+(editor.record?.id||'new')} {...editor} profiles={profiles} catalog={catalog} currentUser={currentUser} onClose={()=>setEditor(null)} onSave={save}/>}
  </section>;
}
