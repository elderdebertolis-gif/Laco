import React, { useEffect, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, ChevronDown, Heart, X } from 'lucide-react';
import { publicApiFetch } from './api.js';
import { guestLabel } from './guest-counts.js';
import { coupleFirstNames, invitationAddressee } from './invitation-text.js';
import './rsvp.css';

const formatDate=value=>new Date(`${String(value).slice(0,10)}T12:00:00`)
  .toLocaleDateString('pt-BR',{day:'numeric',month:'long',year:'numeric'});

function Branch({className}){
  return <svg className={className} viewBox="0 0 130 190" fill="none" aria-hidden="true">
    <path d="M12 181C39 150 62 112 74 65C81 39 89 20 106 8"/>
    <path d="M30 157C14 153 9 141 8 125C22 129 31 138 30 157ZM43 139C26 132 23 117 25 104C39 110 47 121 43 139ZM54 118C39 111 35 98 38 85C51 91 59 102 54 118ZM65 93C51 84 51 71 55 59C67 68 71 79 65 93ZM73 69C65 56 68 44 75 34C82 46 82 58 73 69Z"/>
    <path d="M37 149C54 153 69 146 76 133C61 130 47 135 37 149ZM50 128C70 129 83 118 88 105C71 104 58 113 50 128ZM61 105C80 103 91 91 95 77C78 80 67 90 61 105ZM69 81C88 77 99 63 101 50C86 54 75 66 69 81ZM79 52C95 46 104 34 106 22C93 27 83 38 79 52Z"/>
  </svg>;
}

export function RsvpPage({token}){
  const [invitation,setInvitation]=useState(null),[people,setPeople]=useState([]),[answer,setAnswer]=useState('');
  const [message,setMessage]=useState(''),[saving,setSaving]=useState(false),[submitted,setSubmitted]=useState(false);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    publicApiFetch('/rsvp/'+encodeURIComponent(token)).then(async response=>{
      if(!response.ok)throw new Error('Este convite não foi encontrado.');
      return response.json();
    }).then(row=>{
      if(!active)return;
      setInvitation(row);setAnswer(row.status==='pending'?'':row.status);
      setSubmitted(row.status!=='pending');
      setPeople(row.people.map(p=>({...p,diet:p.diet==='—'?'':p.diet||'',accessibility:p.accessibility||''})));
    }).catch(error=>{if(active)setMessage(error.message)}).finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[token]);
  const change=(id,field,value)=>setPeople(previous=>previous.map(p=>p.id===id?{...p,[field]:value}:p));
  const submit=async event=>{
    event.preventDefault();setSaving(true);setMessage('');
    try{
      const response=await publicApiFetch('/rsvp/'+encodeURIComponent(token),{
        method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({status:answer,people:people.map(({id,diet,accessibility})=>({id,diet,accessibility}))}),
      });
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||'Não foi possível salvar a resposta.');
      setInvitation({...invitation,status:answer});setSubmitted(true);
    }catch(error){setMessage(error.message)}finally{setSaving(false)}
  };
  const names=invitation?coupleFirstNames(invitation):[];
  return <main className="invite-page">
    <div className="invite-shell">
      <article className="invite-card">
        <header className="invite-hero">
          <Branch className="invite-branch invite-branch-left"/><Branch className="invite-branch invite-branch-right"/>
          <div className="invite-hero-content">
            <div className="invite-brand">laço <span>✦</span></div>
            <p className="invite-eyebrow">CONVITE DE CASAMENTO</p>
            <h1>{names.length?names.map((name,index)=><React.Fragment key={index}>{index>0&&<em> e </em>}{name}</React.Fragment>):'Nosso casamento'}</h1>
            {invitation?.weddingDate&&<p className="invite-date"><CalendarDays size={16}/>{formatDate(invitation.weddingDate)}</p>}
          </div>
        </header>
        <div className="invite-body">
          {loading?<p className="invite-muted" role="status">Carregando convite…</p>:!invitation?
            <p className="invite-error" role="alert">{message||'Este convite não está disponível.'}</p>:submitted?
            <section className="invite-success" role="status">
              <div className="invite-success-icon"><CheckCircle2 size={26}/></div>
              <h2>{answer==='confirmed'?'Presença confirmada':'Resposta registrada'}</h2>
              <p>{answer==='confirmed'?'Agradecemos a confirmação. Será um prazer celebrar com vocês.':'Agradecemos por avisar. Sentiremos sua falta.'}</p>
              <button className="invite-secondary" onClick={()=>{setSubmitted(false);setMessage('')}}>Alterar resposta</button>
            </section>:<>
              <div className="invite-greeting"><p className="invite-eyebrow">{people.length>1?'PARA VOCÊS':'PARA VOCÊ'}</p>
                <h2>Olá, {invitationAddressee(people)}!</h2>
                <p>{people.length>1?'Esperamos vocês para celebrar este dia com a gente.':'Esperamos você para celebrar este dia com a gente.'}</p>
              </div>
              <form onSubmit={submit}>
                <fieldset className="invite-choice-group">
                  <legend>{people.length>1?'Vocês poderão comparecer?':'Você poderá comparecer?'}</legend>
                  <div className="invite-choices">
                    {[['confirmed','Confirmar presença',Check],['declined',people.length>1?'Não poderemos ir':'Não poderei ir',X]].map(([value,label,Icon])=>
                      <label key={value} className={`invite-choice ${answer===value?'is-selected':''}`}>
                        <input type="radio" name="answer" value={value} checked={answer===value} onChange={()=>setAnswer(value)} required/>
                        <Icon size={19}/><span>{label}</span>
                      </label>)}
                  </div>
                </fieldset>
                {answer==='confirmed'&&<section className="invite-notes">
                  <h3>Informações adicionais</h3><p>Se necessário, informe restrições alimentares ou necessidades de acessibilidade.</p>
                  {people.map(p=><details className="invite-person-details" key={p.id}>
                    <summary><span>{guestLabel(p)}</span><ChevronDown size={16}/></summary>
                    <div><label className="invite-field"><span>Restrição alimentar</span>
                      <input value={p.diet} onChange={e=>change(p.id,'diet',e.target.value)} placeholder="Opcional" maxLength={500}/></label>
                      <label className="invite-field"><span>Acessibilidade ou observações</span>
                        <textarea rows="2" value={p.accessibility} onChange={e=>change(p.id,'accessibility',e.target.value)} placeholder="Opcional" maxLength={2000}/></label>
                    </div>
                  </details>)}
                </section>}
                {message&&<p className="invite-error" role="alert">{message}</p>}
                <button className="invite-submit" disabled={!answer||saving}>{saving?'Enviando…':'Enviar resposta'}</button>
                {invitation.rsvpDeadline&&<p className="invite-deadline">Responda até {formatDate(invitation.rsvpDeadline)}.</p>}
              </form>
            </>}
        </div>
      </article>
      <p className="invite-footer"><Heart size={13}/> Convite digital · Laço</p>
    </div>
  </main>;
}
