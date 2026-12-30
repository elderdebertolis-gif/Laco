import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from './api.js';

const currency = n => Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const today = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
function monthDate(date,offset){
  const [y,m,d]=date.split('-').map(Number),first=new Date(Date.UTC(y,m-1+offset,1));
  const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(d,last))).toISOString().slice(0,10);
}

function PlanEditor({target,payments,onSave,close}){
  const related=payments.filter(p=>target.type==='vendor'?String(p.vendorId)===String(target.id):String(p.expenseId)===String(target.id));
  const recorded=related.filter(p=>p.paidAt).reduce((s,p)=>s+Math.round(Number(p.amount)*100),0);
  const legacyPaid=Math.max(0,Math.round(target.paid*100)-recorded);
  const [contract,setContract]=useState(String(target.total));
  const [method,setMethod]=useState(target.method||'A combinar'),[notes,setNotes]=useState(target.notes||'');
  const [rows,setRows]=useState(()=>{
    const pending=related.filter(p=>!p.paidAt).map(p=>({id:p.id,kind:p.source==='entry-plan'?'entry':'installment',amount:String(p.amount),dueDate:String(p.dueDate).slice(0,10),description:p.description||''}));
    if(legacyPaid>0)pending.unshift({kind:'entry',amount:(legacyPaid/100).toFixed(2),dueDate:'',paid:true,legacy:true});
    return pending;
  });
  const [count,setCount]=useState(1),[first,setFirst]=useState(today),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const cents=r=>Math.round(Number(r.amount||0)*100);
  const contractCents=Math.round(Number(contract||0)*100),paidCents=recorded+rows.filter(r=>r.kind==='entry'&&r.paid).reduce((s,r)=>s+cents(r),0);
  const total=rows.filter(r=>!r.paid).reduce((s,r)=>s+cents(r),0),available=contractCents-paidCents;
  const hasEntry=rows.some(r=>r.kind==='entry')||related.some(p=>p.paidAt&&p.source==='entry-plan');
  const update=(index,field,value)=>setRows(old=>old.map((row,i)=>i===index?{...row,[field]:value}:row));
  const generate=()=>{
    const n=Number(count);
    const entries=rows.filter(r=>r.kind==='entry'),remaining=available-entries.filter(r=>!r.paid).reduce((s,r)=>s+cents(r),0);
    if(!Number.isInteger(n)||n<1||n+entries.length>60||!first||remaining<n){setError('Informe uma quantidade, data inicial e saldo suficiente após a entrada.');return}
    if(rows.some(r=>r.kind!=='entry')&&!window.confirm('Substituir as demais parcelas em aberto pela divisão automática?'))return;
    const base=Math.floor(remaining/n),extra=remaining%n;
    const offset=entries.length||Number(related.some(p=>p.paidAt&&p.source==='entry-plan'));
    setRows([...entries,...Array.from({length:n},(_,i)=>({kind:'installment',amount:((base+(i<extra?1:0))/100).toFixed(2),dueDate:monthDate(first,i),description:`Parcela ${i+1+offset}/${n+offset}`}))]);setError('');
  };
  const save=async e=>{
    e.preventDefault();
    if(total>available){setError('A soma das parcelas supera o saldo a pagar.');return}
    setBusy(true);setError('');
    try{await api(`/payment-plans/${target.type}/${target.id}`,{method:'PATCH',body:JSON.stringify({installments:rows,financials:{total:contract,openingPaid:0,method,notes}})});await onSave()}
    catch(err){setError(err.message)}finally{setBusy(false)}
  };
  return <form onSubmit={save} className="plan-form">
    {target.type==='vendor'&&<div className="plan-financial-fields">
      <label>Valor do contrato (R$)<input required type="number" min="0" step="0.01" value={contract} onChange={e=>setContract(e.target.value)}/></label>
      <label>Forma de pagamento<select value={method} onChange={e=>setMethod(e.target.value)}>{['A combinar','Pix','Boleto','Transferência ou depósito','Cartão de crédito','Cartão de débito','Dinheiro','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Condições e observações<input value={notes} maxLength={1000} onChange={e=>setNotes(e.target.value)}/></label>
      <p className="modal-hint">A entrada e as demais parcelas compõem o valor do contrato.</p>
    </div>}
    <div className="plan-summary"><div><small>Valor total</small><strong>{currency(contractCents/100)}</strong></div><div><small>Já pago</small><strong>{currency(paidCents/100)}</strong></div><div><small>Falta pagar</small><strong>{currency(available/100)}</strong></div></div>
    {!hasEntry&&<button type="button" className="payment-mark plan-add-entry" disabled={rows.length>=60} onClick={()=>setRows(old=>[{kind:'entry',amount:'',dueDate:'',paid:false},...old])}><Plus size={15}/> Adicionar entrada</button>}
    <div className="plan-generator"><strong>Dividir o saldo restante automaticamente</strong><div><label>Parcelas após entrada<input type="number" min="1" max="60" value={count} onChange={e=>setCount(e.target.value)}/></label><label>Primeiro vencimento<input type="date" value={first} onChange={e=>setFirst(e.target.value)}/></label><button type="button" className="payment-mark" onClick={generate}>Gerar parcelas</button></div></div>
    <div className="plan-heading"><strong>Parcelas do plano · {rows.length+related.filter(p=>p.paidAt).length}</strong><button type="button" className="payment-mark" disabled={rows.length>=60} onClick={()=>setRows(old=>[...old,{kind:'installment',amount:'',dueDate:today(),description:''}])}><Plus size={15}/> Adicionar parcela</button></div>
    {rows.map((row,i)=><div className="plan-row-wrap" key={row.id||`new-${i}`}>{row.kind==='entry'&&<div className="plan-entry-label"><strong>Entrada</strong><label><input type="checkbox" checked={Boolean(row.paid)} onChange={e=>update(i,'paid',e.target.checked)}/> Já paga</label></div>}{row.legacy&&<p className="modal-hint">Informe a data da entrada anteriormente registrada.</p>}<div className="plan-row"><span>{i+1}</span><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={row.amount} onChange={e=>update(i,'amount',e.target.value)}/></label><label>{row.kind==='entry'&&row.paid?'Data do pagamento':'Vencimento'}<input required type="date" value={row.dueDate} onChange={e=>update(i,'dueDate',e.target.value)}/></label><button type="button" className="icon-btn danger" onClick={()=>{if(row.legacy&&!window.confirm('Remover o valor anteriormente pago?'))return;setRows(old=>old.filter((_,j)=>i!==j))}} aria-label="Remover parcela"><Trash2 size={16}/></button></div></div>)}
    <p className="plan-balance">Agendado {currency(total/100)} · Sem agendamento {currency((available-total)/100)}</p>
    {related.some(p=>p.paidAt)&&<div className="plan-history"><strong>Histórico de parcelas pagas</strong>{related.filter(p=>p.paidAt).map(p=><p key={p.id}>{p.source==='entry-plan'?'Entrada':p.description||'Parcela'} · {currency(p.amount)} · {String(p.dueDate).slice(0,10).split('-').reverse().join('/')}</p>)}</div>}
    {error&&<p role="alert" className="plan-error">{error}</p>}
    <button className="primary" disabled={busy} type="submit">{busy?'Salvando…':'Salvar parcelas'}</button>
  </form>;
}

export function PaymentPlanModal({vendors,expenses,payments,close,onSaved,initialTarget=''}){
  const targets=[...vendors.map(v=>({type:'vendor',id:v.id,name:v.name,total:Number(v.contractAmount||0),paid:Number(v.paidAmount||0),method:v.paymentMethod,notes:v.paymentNotes})),...expenses.map(v=>({type:'expense',id:v.id,name:v.name,total:Number(v.amount||0),paid:Number(v.paid||0)})).filter(v=>v.total>v.paid)];
  const [selected,setSelected]=useState(()=>initialTarget|| (targets[0]?`${targets[0].type}:${targets[0].id}`:''));
  const target=targets.find(v=>`${v.type}:${v.id}`===selected);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section className="modal plan-modal" role="dialog" aria-modal="true" aria-label="Gerenciar parcelas"><button className="modal-close" onClick={close} aria-label="Fechar"><X size={20}/></button><p className="eyebrow">GESTÃO FINANCEIRA</p><h2>Gerenciar parcelas</h2>
    <label className="plan-target">Contrato ou despesa<select value={selected} onChange={e=>setSelected(e.target.value)}>{!targets.length&&<option value="">Nenhum saldo disponível</option>}{targets.map(v=><option key={`${v.type}:${v.id}`} value={`${v.type}:${v.id}`}>{v.name} · {v.type==='vendor'?'Fornecedor':'Despesa'}</option>)}</select></label>
    {target&&<PlanEditor key={selected} target={target} payments={payments} onSave={onSaved} close={close}/>}
  </section></div>;
}
