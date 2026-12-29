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
  const [contract,setContract]=useState(String(target.total)),[opening,setOpening]=useState((Math.max(0,Math.round(target.paid*100)-recorded)/100).toFixed(2));
  const [method,setMethod]=useState(target.method||'A combinar'),[notes,setNotes]=useState(target.notes||'');
  const [rows,setRows]=useState(()=>related.filter(p=>!p.paidAt).map(p=>({id:p.id,amount:String(p.amount),dueDate:String(p.dueDate).slice(0,10),description:p.description||''})));
  const [count,setCount]=useState(1),[first,setFirst]=useState(today),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const contractCents=Math.round(Number(contract||0)*100),paidCents=Math.round(Number(opening||0)*100)+recorded;
  const total=rows.reduce((s,r)=>s+Math.round(Number(r.amount||0)*100),0),available=contractCents-paidCents;
  const update=(index,field,value)=>setRows(old=>old.map((row,i)=>i===index?{...row,[field]:value}:row));
  const generate=()=>{
    const n=Number(count);
    if(!Number.isInteger(n)||n<1||n>60||!first||available<n){setError('Informe de 1 a 60 parcelas, data inicial e saldo suficiente.');return}
    if(rows.length&&!window.confirm('Substituir as parcelas em aberto pela divisão automática?'))return;
    const base=Math.floor(available/n),extra=available%n;
    setRows(Array.from({length:n},(_,i)=>({amount:((base+(i<extra?1:0))/100).toFixed(2),dueDate:monthDate(first,i),description:`Parcela ${i+1}/${n}`})));setError('');
  };
  const save=async e=>{
    e.preventDefault();
    if(total>available){setError('A soma das parcelas supera o saldo a pagar.');return}
    setBusy(true);setError('');
    try{await api(`/payment-plans/${target.type}/${target.id}`,{method:'PATCH',body:JSON.stringify({installments:rows,...(target.type==='vendor'?{financials:{total:contract,openingPaid:opening,method,notes}}:{})})});await onSave()}
    catch(err){setError(err.message)}finally{setBusy(false)}
  };
  return <form onSubmit={save} className="plan-form">
    {target.type==='vendor'&&<div className="plan-financial-fields">
      <label>Valor do contrato (R$)<input required type="number" min="0" step="0.01" value={contract} onChange={e=>setContract(e.target.value)}/></label>
      <label>Pago anteriormente, sem parcela (R$)<input required type="number" min="0" step="0.01" value={opening} onChange={e=>setOpening(e.target.value)}/></label>
      <label>Forma de pagamento<select value={method} onChange={e=>setMethod(e.target.value)}>{['A combinar','Pix','Boleto','Transferência ou depósito','Cartão de crédito','Cartão de débito','Dinheiro','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Condições e observações<input value={notes} maxLength={1000} onChange={e=>setNotes(e.target.value)}/></label>
      <p className="modal-hint">Pagamentos registrados em parcelas são somados automaticamente ao valor já pago.</p>
    </div>}
    <div className="plan-summary"><div><small>Valor total</small><strong>{currency(contractCents/100)}</strong></div><div><small>Já pago</small><strong>{currency(paidCents/100)}</strong></div><div><small>Falta pagar</small><strong>{currency(available/100)}</strong></div></div>
    <div className="plan-generator"><strong>Dividir saldo automaticamente</strong><div><label>Quantidade<input type="number" min="1" max="60" value={count} onChange={e=>setCount(e.target.value)}/></label><label>Primeiro vencimento<input type="date" value={first} onChange={e=>setFirst(e.target.value)}/></label><button type="button" className="payment-mark" onClick={generate}>Gerar parcelas</button></div></div>
    <div className="plan-heading"><strong>Parcelas em aberto</strong><button type="button" className="payment-mark" disabled={rows.length>=60} onClick={()=>setRows(old=>[...old,{amount:'',dueDate:today(),description:''}])}><Plus size={15}/> Adicionar</button></div>
    {rows.map((row,i)=><div className="plan-row" key={row.id||`new-${i}`}><span>{i+1}</span><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={row.amount} onChange={e=>update(i,'amount',e.target.value)}/></label><label>Vencimento<input required type="date" value={row.dueDate} onChange={e=>update(i,'dueDate',e.target.value)}/></label><button type="button" className="icon-btn danger" onClick={()=>setRows(old=>old.filter((_,j)=>i!==j))} aria-label="Remover parcela"><Trash2 size={16}/></button></div>)}
    <p className="plan-balance">Agendado {currency(total/100)} · Sem agendamento {currency((available-total)/100)}</p>
    {related.some(p=>p.paidAt)&&<p className="modal-hint">{related.filter(p=>p.paidAt).length} parcela(s) paga(s) preservada(s) no histórico.</p>}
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
