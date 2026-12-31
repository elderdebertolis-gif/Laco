import React, { useState } from 'react';
import { X } from 'lucide-react';
import { GuestChildrenFields, GuestProfileFields, buffetOption, initialGuestProfile, profilePayload } from './guest-children.jsx';

const groups=['Família da noiva','Família do noivo','Amigos','Trabalho','Outros'];
const Field=({label,name,initial='',type='text',required=false,maxLength=150})=><label className="field">
  <span>{label}</span><input name={name} type={type} defaultValue={initial??''} required={required} maxLength={maxLength}/>
</label>;
const Notes=({name,initial=''})=><label className="field"><span>Acessibilidade e observações</span>
  <textarea name={name} rows={2} maxLength={2000} defaultValue={initial}/></label>;

export function GuestEditor({record,onClose,onSave}){
  const editing=Boolean(record?.id),[profile,setProfile]=useState(()=>initialGuestProfile(record));
  const [children,setChildren]=useState([]),[companion,setCompanion]=useState(''),[companionFlag,setCompanionFlag]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('');
    const values=Object.fromEntries(new FormData(event.currentTarget));
    Object.assign(values,profilePayload(profile),{
      additionalGuestName:companion.trim(),additionalIsGodparent:companionFlag??profile.isGodparent,
      children:children.map(child=>({name:child.name,age:Number(child.age),buffetIncluded:buffetOption(child.buffet),isGodparent:Boolean(child.isGodparent)})),
    });
    try{if(await onSave(values)===false)setError('Não foi possível salvar. Revise os dados e tente novamente.')}
    catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onClose()}}>
    <section className="modal guest-editor" role="dialog" aria-modal="true" aria-labelledby="guest-editor-title">
      <button className="modal-close" onClick={onClose} disabled={busy} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">CONVIDADOS</p><h2 id="guest-editor-title">{editing?'Editar convidado':'Novo convite'}</h2>
      <form onSubmit={submit}>
        <section className="guest-editor-section"><h3>{editing?'Dados do convidado':'Convidado principal'}</h3>
          <Field label="Nome completo" name="name" initial={record?.name} required/>
          <GuestProfileFields profile={profile} setProfile={setProfile}/>
          <Field label="Telefone ou contato" name="phone" initial={record?.phone} type="tel"/>
          <Field label="Restrição alimentar" name="diet" initial={record?.diet==='—'?'':record?.diet} maxLength={500}/>
          <Notes name="accessibility" initial={record?.accessibility}/>
        </section>
        {!editing&&<>
          <section className="guest-editor-section"><h3>Acompanhante</h3><p>Opcional. A confirmação será compartilhada com o convite.</p>
            <label className="field"><span>Nome do acompanhante</span><input value={companion} maxLength={150} onChange={e=>setCompanion(e.target.value)} placeholder="Nome completo"/></label>
            {companion.trim()&&<>
              <label className="guest-flag-check"><input type="checkbox" checked={companionFlag??profile.isGodparent}
                onChange={e=>setCompanionFlag(e.target.checked)}/>Padrinho ou madrinha</label>
              <details className="guest-extra-details"><summary>Contato e necessidades do acompanhante</summary>
                <Field label="Telefone ou contato" name="additionalPhone" type="tel"/>
                <Field label="Restrição alimentar" name="additionalDiet" maxLength={500}/>
                <Notes name="additionalAccessibility"/>
              </details>
            </>}
          </section>
          <GuestChildrenFields children={children} setChildren={setChildren}/>
        </>}
        <section className="guest-editor-section"><h3>Convite</h3><div className="guest-editor-grid">
          <label className="field"><span>Grupo</span><select name="group" defaultValue={record?.group||groups[0]}>
            {groups.map(group=><option key={group}>{group}</option>)}
          </select></label>
          <Field label="Prazo para confirmar" name="rsvpDeadline" initial={record?.rsvpDeadline} type="date"/>
        </div></section>
        {error&&<p role="alert" className="auth-message">{error}</p>}
        <div className="guest-editor-actions"><button type="button" className="access-secondary" onClick={onClose}>Cancelar</button>
          <button className="primary" disabled={busy}>{busy?'Salvando…':'Salvar'}</button></div>
      </form>
    </section>
  </div>;
}
