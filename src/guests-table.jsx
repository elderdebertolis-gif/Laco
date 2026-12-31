import React from 'react';
import { CalendarDays, ClipboardList, Heart, Pencil, Phone, Trash2, Utensils } from 'lucide-react';
import { guestLabel } from './guest-counts.js';
import './guests.css';

function GuestStatus({guest,disabled,onChange}){
  return <select className={`guest-status-select ${guest.status}`} aria-label={`Confirmação do convite de ${guest.name}`}
    value={guest.status} disabled={disabled} onChange={e=>onChange(e.target.value)}>
    <option value="pending">Aguardando</option><option value="confirmed">Confirmado</option><option value="declined">Não irá</option>
  </select>;
}

export function GuestsTable({guests,siteSlug,search,filter,godparentsOnly,canEdit,onStatus,onEdit,onDelete,notify,formatDate}){
  const groups=new Map();
  for(const guest of guests){
    const key=guest.invitationGroup||guest.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(guest);
  }
  const visible=[...groups.entries()].filter(([,people])=>
    (!godparentsOnly||people.some(p=>p.isGodparent))&&
    people.some(g=>g.name.toLowerCase().includes(search.toLowerCase())&&(filter==='all'||g.status===filter)));
  const copy=guest=>navigator.clipboard.writeText(siteSlug?`${window.location.origin}/casamento/${siteSlug}?convite=${guest.rsvpToken}`:`${window.location.origin}/rsvp/${guest.rsvpToken}`)
    .then(()=>notify('Link de RSVP copiado')).catch(()=>notify('Não foi possível copiar o link'));
  return <section className="guest-invitation-list" aria-label="Convites">
    {visible.map(([key,people])=>{
      const primary=people[0];
      return <article className="guest-invitation-card" key={key}>
        <header><div className="guest-invitation-heading"><div className="guest-invitation-avatar">{primary.name[0]}</div>
          <div><h2>{people.map(guestLabel).join(' + ')}</h2>
            <div className="guest-invitation-meta"><span>{[...new Set(people.map(p=>p.group))].join(' / ')}</span>
              <span>{people.length} {people.length===1?'pessoa':'pessoas'}</span></div>
          </div></div>
          <div className="guest-invitation-status"><small>Confirmação do convite</small>
            <GuestStatus guest={primary} disabled={!canEdit} onChange={status=>onStatus(primary,status)}/>
          </div>
        </header>
        <div className="guest-invitation-people">{people.map(g=><div className="guest-invitation-person" key={g.id}>
          <div className="guest-person-info"><strong>{guestLabel(g)}</strong>
            {g.isGodparent&&<span className="guest-godparent"><Heart size={12}/>Padrinho/madrinha</span>}
            {g.phone&&<small><Phone size={12}/>{g.phone}</small>}
            {g.diet&&g.diet!=='—'&&<small><Utensils size={12}/>{g.diet}</small>}
            {g.accessibility&&<small>{g.accessibility}</small>}
          </div>
          {canEdit&&<div className="guest-person-actions">
            <button onClick={()=>onEdit(g)} aria-label={`Editar ${g.name}`}><Pencil size={14}/>Editar</button>
            <button className="danger-action" onClick={()=>onDelete(g)} aria-label={`Excluir ${g.name}`} title="Excluir"><Trash2 size={15}/></button>
          </div>}
        </div>)}</div>
        <footer>
          {primary.rsvpDeadline&&<span><CalendarDays size={14}/>Responder até {formatDate(primary.rsvpDeadline)}</span>}
          <button className="guest-copy-link" onClick={()=>copy(primary)}><ClipboardList size={14}/>Copiar RSVP</button>
        </footer>
      </article>;
    })}
    {!visible.length&&<div className="empty">{guests.length?'Nenhum convite corresponde ao filtro.':'Adicione o primeiro convite para começar.'}</div>}
  </section>;
}
