import React, { useState } from 'react';
import { CalendarDays, Check, Plus, Trash2, X } from 'lucide-react';
import { api } from './api.js';
import { PixKeyCopy } from './pix-key.jsx';

const currency=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cents=n=>Math.round(Number(n||0)*100);
const today=()=>{
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
};
function monthDate(date,offset){
  const [y,m,d]=date.split('-').map(Number),first=new Date(Date.UTC(y,m-1+offset,1));
  const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(d,last))).toISOString().slice(0,10);
}
const displayDate=date=>date?String(date).slice(0,10).split('-').reverse().join('/'):'—';

function PlanEditor({target,payments,onSave,onDirty}){
  const related=payments.filter(p=>target.type==='vendor'?String(p.vendorId)===String(target.id):String(p.expenseId)===String(target.id));
  const paidHistory=related.filter(p=>p.paidAt);
  const recorded=paidHistory.reduce((sum,p)=>sum+cents(p.amount),0);
  const opening=Math.max(0,cents(target.paid)-recorded);
  const paidEntry=paidHistory.find(p=>p.source==='entry-plan');
  const pendingEntry=related.find(p=>!p.paidAt&&p.source==='entry-plan');
  const pendingRows=related.filter(p=>!p.paidAt&&p.source!=='entry-plan').map(p=>({
    id:p.id,amount:String(p.amount),dueDate:String(p.dueDate).slice(0,10),description:p.description||'',
  }));
  const [contract,setContract]=useState(String(target.total));
  const [method,setMethod]=useState(target.method||'A combinar'),[notes,setNotes]=useState(target.notes||'');
  const [pixKey,setPixKey]=useState(target.pixKey||'');
  const [hasEntry,setHasEntry]=useState(Boolean(pendingEntry));
  const [entry,setEntry]=useState(()=>({id:pendingEntry?.id,amount:pendingEntry?String(pendingEntry.amount):'',
    dueDate:pendingEntry?String(pendingEntry.dueDate).slice(0,10):today(),paid:false}));
  const [rows,setRows]=useState(pendingRows);
  const [mode,setMode]=useState(pendingRows.length?'manual':'auto');
  const [count,setCount]=useState(String(pendingRows.length||1));
  const [first,setFirst]=useState(pendingRows.map(p=>p.dueDate).sort()[0]||today());
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const change=fn=>value=>{fn(value);onDirty()};
  const total=cents(contract),entryCents=hasEntry&&!paidEntry?cents(entry.amount):0;
  const paid=recorded+opening+(hasEntry&&!paidEntry&&entry.paid?entryCents:0);
  const remaining=total-recorded-opening-entryCents;
  const n=Number(count),validCount=Number.isInteger(n)&&n>=1&&n<=60-(hasEntry&&!paidEntry?1:0);
  const generated=()=>{
    if(!validCount||!first||remaining<=0)return [];
    const base=Math.floor(remaining/n),extra=remaining%n;
    if(base<1)return [];
    return Array.from({length:n},(_,i)=>({
      id:pendingRows[i]?.id,amount:((base+(i<extra?1:0))/100).toFixed(2),
      dueDate:monthDate(first,i),description:`Parcela ${i+1}/${n}`,
    }));
  };
  const shown=mode==='auto'?generated():rows;
  const scheduled=shown.reduce((sum,r)=>sum+cents(r.amount),0);
  const unallocated=remaining-scheduled;
  const setEntryField=(field,value)=>{setEntry(old=>({...old,[field]:value}));onDirty()};
  const editRows=next=>{setRows(next);setMode('manual');onDirty()};
  const updateRow=(index,field,value)=>editRows(shown.map((r,i)=>i===index?{...r,[field]:value}:r));
  const automatic=()=>{
    if(mode==='manual'&&rows.length&&!window.confirm('Redistribuir as parcelas em aberto? Os valores e datas atuais serão substituídos.'))return;
    setCount(String(rows.length||1));setFirst(rows[0]?.dueDate||first||today());setMode('auto');onDirty();
  };
  const save=async event=>{
    event.preventDefault();setError('');
    if(!Number.isFinite(Number(contract))||total<0||remaining<0){setError('O valor total precisa cobrir os pagamentos anteriores e a entrada.');return}
    if(hasEntry&&!paidEntry&&(entryCents<=0||!entry.dueDate)){setError('Informe o valor e a data da entrada.');return}
    if(mode==='auto'&&remaining>0&&(!validCount||!first||!shown.length)){setError('Revise a quantidade e a data da primeira parcela.');return}
    if(shown.some(r=>!Number.isFinite(Number(r.amount))||cents(r.amount)<=0||!r.dueDate)||unallocated<0){
      setError('Revise os valores e vencimentos. As parcelas não podem superar o saldo.');return;
    }
    const installments=[
      ...(hasEntry&&!paidEntry?[{...entry,kind:'entry'}]:[]),
      ...shown.map((r,i)=>({...r,kind:'installment',description:r.description||`Parcela ${i+1}/${shown.length}`})),
    ];
    setBusy(true);
    try{
      await api(`/payment-plans/${target.type}/${target.id}`,{method:'PATCH',body:JSON.stringify({
        installments,financials:{total:contract,openingPaid:(opening/100).toFixed(2),method,notes,pixKey},
      })});
      await onSave();
    }catch(reason){setError(reason.message)}finally{setBusy(false)}
  };
  return <form className="plan-form" onSubmit={save}>
    <div className="plan-summary">
      <div><small>Valor total</small><strong>{currency(total/100)}</strong></div>
      <div><small>Já pago</small><strong>{currency(paid/100)}</strong></div>
      <div><small>Em aberto</small><strong>{currency((total-paid)/100)}</strong></div>
    </div>
    <section className="plan-step">
      <div className="plan-step-title"><b>1</b><div><h3>Valor do contrato</h3><p>Informe o total combinado.</p></div></div>
      <div className="plan-financial-fields">
        <label>Valor total (R$)<input required type="number" min="0" step="0.01" value={contract} onChange={e=>change(setContract)(e.target.value)}/></label>
        {target.type==='vendor'&&<label>Forma de pagamento<select value={method} onChange={e=>change(setMethod)(e.target.value)}>{['A combinar','Pix','Boleto','Transferência ou depósito','Cartão de crédito','Cartão de débito','Dinheiro','Outro'].map(v=><option key={v}>{v}</option>)}</select></label>}
        {target.type==='vendor'&&method==='Pix'&&<div className="plan-wide plan-pix-field">
          <label>Chave Pix do fornecedor (opcional)<input value={pixKey} maxLength={200} onChange={e=>change(setPixKey)(e.target.value)} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória"/></label>
          <small className="plan-hint">A chave ficará salva neste fornecedor para os próximos pagamentos.</small>
          <PixKeyCopy key={pixKey} value={pixKey.trim()}/>
        </div>}
        {target.type==='vendor'&&<label className="plan-wide">Observações<input value={notes} maxLength={1000} onChange={e=>change(setNotes)(e.target.value)} placeholder="Condições combinadas (opcional)"/></label>}
      </div>
    </section>
    <section className="plan-step">
      <div className="plan-step-title"><b>2</b><div><h3>Entrada</h3><p>Se houver um sinal, informe o valor e a data.</p></div></div>
      {paidEntry?<div className="plan-paid-entry"><Check size={16}/> Entrada paga · {currency(paidEntry.amount)} · {displayDate(paidEntry.paidAt)}</div>:
        <><label className="plan-check"><input type="checkbox" checked={hasEntry} onChange={e=>change(setHasEntry)(e.target.checked)}/> Este contrato tem entrada</label>
          {hasEntry&&<div className="plan-entry-fields">
            <label>Valor da entrada (R$)<input required type="number" min="0.01" step="0.01" value={entry.amount} onChange={e=>setEntryField('amount',e.target.value)} placeholder="0,00"/></label>
            <label>{entry.paid?'Data do pagamento':'Vencimento da entrada'}<input required type="date" value={entry.dueDate} onChange={e=>setEntryField('dueDate',e.target.value)}/></label>
            <label className="plan-check plan-wide"><input type="checkbox" checked={entry.paid} onChange={e=>setEntryField('paid',e.target.checked)}/> A entrada já foi paga</label>
          </div>}</>}
      {opening>0&&<p className="plan-hint">Pagamentos anteriores sem parcela vinculada · {currency(opening/100)}. Esse valor será preservado.</p>}
    </section>
    <section className="plan-step">
      <div className="plan-step-title"><b>3</b><div><h3>Parcelas do saldo</h3><p>Divida o restante em parcelas mensais ou ajuste cada parcela.</p></div></div>
      <div className="plan-mode-actions">
        <button type="button" className={mode==='auto'?'selected':''} onClick={()=>{if(mode!=='auto')automatic()}}>Dividir automaticamente</button>
        <button type="button" className={mode==='manual'?'selected':''} onClick={()=>{if(mode!=='manual')editRows(shown)}}>Editar uma a uma</button>
      </div>
      {mode==='auto'&&<div className="plan-entry-fields">
        <label>Quantidade de parcelas<input type="number" min="1" max={60-(hasEntry&&!paidEntry?1:0)} step="1" value={count} onChange={e=>change(setCount)(e.target.value)}/></label>
        <label>Primeiro vencimento<input type="date" value={first} onChange={e=>change(setFirst)(e.target.value)}/></label>
        <p className="plan-hint plan-wide">O saldo é dividido automaticamente. As datas avançam mês a mês.</p>
      </div>}
      <div className="plan-heading"><strong>Prévia das parcelas em aberto</strong>
        {mode==='manual'&&<button type="button" className="payment-mark" disabled={rows.length+(hasEntry&&!paidEntry?1:0)>=60} onClick={()=>editRows([...shown,{amount:'',dueDate:shown.at(-1)?.dueDate||today(),description:''}])}><Plus size={14}/> Adicionar</button>}</div>
      {shown.length?<div className="plan-preview">{shown.map((row,i)=><div className="plan-preview-row" key={row.id||'new-'+i}>
        <span className="plan-row-number">{i+1}</span>
        {mode==='auto'?<><span><CalendarDays size={14}/> {displayDate(row.dueDate)}</span><strong>{currency(Number(row.amount))}</strong></>:
          <><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={row.amount} onChange={e=>updateRow(i,'amount',e.target.value)}/></label>
            <label>Vencimento<input required type="date" value={row.dueDate} onChange={e=>updateRow(i,'dueDate',e.target.value)}/></label>
            <button type="button" className="icon-btn danger" onClick={()=>editRows(shown.filter((_,j)=>j!==i))} aria-label={'Remover parcela '+(i+1)}><Trash2 size={16}/></button></>}
      </div>)}</div>:<p className="plan-hint">{remaining<=0?'Não há saldo para parcelar.':'Nenhuma parcela definida.'}</p>}
    </section>
    <p className={'plan-balance'+(unallocated<0?' plan-error':'')}>Agendado para o saldo · {currency(scheduled/100)} · {unallocated<0?'Excedente':'Sem agendamento'} {currency(Math.abs(unallocated)/100)}</p>
    {paidHistory.length>0&&<div className="plan-history"><strong>Histórico de pagamentos</strong>{paidHistory.map(p=><p key={p.id}>{p.source==='entry-plan'?'Entrada':p.description||'Parcela'} · {currency(p.amount)} · {displayDate(p.paidAt)}</p>)}</div>}
    {error&&<p role="alert" className="plan-error">{error}</p>}
    <button className="primary" disabled={busy} type="submit">{busy?'Salvando…':'Salvar plano de pagamento'}</button>
  </form>;
}

export function PaymentPlanModal({vendors=[],expenses=[],payments=[],close,onSaved,initialTarget=''}){
  const targets=[...vendors.map(v=>({type:'vendor',id:v.id,name:v.name,total:Number(v.contractAmount||0),paid:Number(v.paidAmount||0),method:v.paymentMethod,notes:v.paymentNotes,pixKey:v.pixKey})),
    ...expenses.map(v=>({type:'expense',id:v.id,name:v.name,total:Number(v.amount||0),paid:Number(v.paid||0)}))];
  const [selected,setSelected]=useState(()=>initialTarget||(targets[0]?`${targets[0].type}:${targets[0].id}`:''));
  const [dirty,setDirty]=useState(false);
  const target=targets.find(v=>`${v.type}:${v.id}`===selected);
  const mayDiscard=()=>!dirty||window.confirm('Descartar as alterações ainda não salvas?');
  const dismiss=()=>{if(mayDiscard())close()};
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)dismiss()}}>
    <section className="modal plan-modal" role="dialog" aria-modal="true" aria-label="Gerenciar parcelas">
      <button className="modal-close" onClick={dismiss} aria-label="Fechar"><X size={20}/></button>
      <p className="eyebrow">GESTÃO FINANCEIRA</p><h2>Plano de pagamento</h2>
      <label className="plan-target">Selecione o contrato ou despesa
        <select value={selected} onChange={e=>{if(mayDiscard()){setSelected(e.target.value);setDirty(false)}}}>
          {!targets.length&&<option value="">Nenhum contrato ou despesa</option>}
          <optgroup label="Fornecedores">{targets.filter(v=>v.type==='vendor').map(v=><option key={v.id} value={'vendor:'+v.id}>{v.name}</option>)}</optgroup>
          <optgroup label="Despesas">{targets.filter(v=>v.type==='expense').map(v=><option key={v.id} value={'expense:'+v.id}>{v.name}</option>)}</optgroup>
        </select>
      </label>
      {target&&<PlanEditor key={selected} target={target} payments={payments} onSave={onSaved} onDirty={()=>setDirty(true)}/>}
      {!targets.length&&<p className="plan-hint">Cadastre um fornecedor ou uma despesa no orçamento para criar o plano.</p>}
    </section>
  </div>;
}
