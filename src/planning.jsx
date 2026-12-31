import React from 'react';
import { Clock3, MapPin, Paperclip, Plus, Trash2, Users } from 'lucide-react';

const today = () => new Date().toISOString().slice(0,10);
const money = value => Number(value || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:2});
const formatDate = value => value ? new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}) : 'Sem prazo';
const Head = ({eyebrow,title,subtitle,action,onAction}) => <div className="page-head"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div>{action&&<button className="primary" onClick={onAction}><Plus size={16}/>{action}</button>}</div>;

export { PaymentsPanel } from './payments-panel.jsx';

export function TimelinePage({events=[],vendors=[],onAdd,onEdit,onDelete}){
  return <><Head eyebrow="DIA DO CASAMENTO" title={<>Roteiro do <em>grande dia</em></>} subtitle="Organize horários, locais e responsáveis em uma sequência só." action="Adicionar etapa" onAction={onAdd}/><div className="timeline-intro"><Clock3 size={18}/><span>Inclua montagem, cerimônia, recepção, transporte e cada momento importante.</span></div><div className="wedding-timeline">{events.length?events.map(event=><article className="wedding-event" key={event.id}><div className="wedding-event-time">{event.time}</div><div className="wedding-event-marker"><i/></div><div className="wedding-event-card"><div className="wedding-event-head"><div><h2>{event.title}</h2>{event.location&&<span><MapPin size={13}/>{event.location}</span>}</div><div className="planning-actions"><button onClick={()=>onEdit(event)}>Editar</button><button className="icon-btn danger" onClick={()=>onDelete('timeline',event.id)} aria-label="Excluir etapa"><Trash2 size={15}/></button></div></div>{event.notes&&<p>{event.notes}</p>}<footer>{event.vendorName&&<span><Paperclip size={13}/>{event.vendorName}</span>}{event.assignedTo&&<span><Users size={13}/>{event.assignedTo}</span>}</footer></div></article>) : <div className="planning-empty"><Clock3 size={24}/><strong>O roteiro começa aqui</strong><span>Cadastre a primeira etapa e vincule o fornecedor ou responsável quando fizer sentido.</span><button className="primary" onClick={onAdd}><Plus size={15}/>Adicionar etapa</button></div>}</div></>;
}

export { DocumentsPage } from './documents.jsx';

export { DecisionsPage } from './decisions.jsx';
