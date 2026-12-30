import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, Filter, Plus, Trash2 } from 'lucide-react';
import { PixKeyCopy } from './pix-key.jsx';

const today=()=>new Date().toISOString().slice(0,10);
const money=value=>Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const formatDate=value=>value?new Date(String(value).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}):'Sem prazo';
const categoryKey=value=>String(value||'Sem categoria').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')||'sem categoria';

export function PaymentsPanel({payments=[],vendors=[],expenses=[],onAdd,onPaid,onDelete}){
  const [status,setStatus]=useState('all'),[category,setCategory]=useState(''),[supplier,setSupplier]=useState('');
  const vendorCategories=new Map(vendors.map(v=>[String(v.id),v.category]));
  const vendorsById=new Map(vendors.map(v=>[String(v.id),v]));
  const expenseCategories=new Map(expenses.map(e=>[String(e.id),e.category]));
  const getCategory=p=>(p.targetType==='vendor'?vendorCategories.get(String(p.vendorId)):expenseCategories.get(String(p.expenseId)))||'Sem categoria';
  const categoryNames=new Map();
  for(const payment of payments){
    const name=String(getCategory(payment)).trim()||'Sem categoria';
    const key=categoryKey(name);
    if(!categoryNames.has(key))categoryNames.set(key,name);
  }
  const categories=[...categoryNames.entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
  const activeCategory=categoryNames.has(category)?category:'';
  const supplierNames=new Map();
  for(const payment of payments){
    if(payment.targetType==='vendor'&&payment.vendorId!=null){
      const id=String(payment.vendorId);
      supplierNames.set(id,payment.targetName||vendors.find(v=>String(v.id)===id)?.name||'Fornecedor '+id);
    }
  }
  const suppliers=[...supplierNames.entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
  const activeSupplier=supplierNames.has(supplier)?supplier:'';
  const overdue=p=>!p.paidAt&&p.dueDate&&String(p.dueDate).slice(0,10)<today();
  const pending=payments.filter(p=>!p.paidAt);
  const dueTotal=pending.reduce((sum,p)=>sum+Number(p.amount||0),0);
  const filtered=payments.filter(p=>
    (status==='all'||status==='paid'&&p.paidAt||status==='open'&&!p.paidAt||status==='overdue'&&overdue(p))&&
    (!activeCategory||categoryKey(getCategory(p))===activeCategory)&&
    (!activeSupplier||p.targetType==='vendor'&&String(p.vendorId)===activeSupplier)
  );
  const clear=()=>{setStatus('all');setCategory('');setSupplier('')};
  return <section className="payment-panel">
    <header><div><span>FLUXO DE PAGAMENTOS</span><h2>Parcelas e vencimentos</h2><p>Acompanhe cada pagamento sem perder o saldo do contrato.</p></div>
      <div className="payment-panel-total"><small>{pending.length} em aberto</small><strong>{money(dueTotal)}</strong></div></header>
    <div className="decision-filters payment-filters" aria-label="Filtrar pagamentos">
      <div className="decision-filter-title"><Filter size={16}/><strong>Filtrar pagamentos</strong></div>
      <label><span>Situação</span><select value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="all">Todas</option><option value="open">Em aberto</option><option value="overdue">Vencidos</option><option value="paid">Pagos</option>
      </select></label>
      <label><span>Categoria</span><select value={activeCategory} onChange={e=>setCategory(e.target.value)}>
        <option value="">Todas as categorias</option>{categories.map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <label><span>Fornecedor</span><select value={activeSupplier} onChange={e=>setSupplier(e.target.value)}>
        <option value="">Todos os fornecedores</option>{suppliers.map(([id,name])=><option key={id} value={id}>{name}</option>)}
      </select></label>
      {(status!=='all'||activeCategory||activeSupplier)&&<button type="button" onClick={clear}>Limpar filtros</button>}
      <small aria-live="polite">{filtered.length} de {payments.length} parcelas</small>
    </div>
    <div className="payment-list">{filtered.length?filtered.map(payment=>{
      const late=overdue(payment);
      const vendor=payment.targetType==='vendor'?vendorsById.get(String(payment.vendorId)):null;
      const pixKey=!payment.paidAt&&vendor?.paymentMethod==='Pix'?vendor.pixKey:'';
      return <article className={'payment-row'+(payment.paidAt?' is-paid':late?' is-overdue':'')} key={payment.id}>
        <div className="payment-date"><CalendarClock size={16}/><span>{formatDate(payment.dueDate)}</span></div>
        <div className="payment-target"><strong>{payment.targetName||'Despesa'}</strong><small>{payment.description||(payment.targetType==='vendor'?'Parcela de fornecedor':'Parcela de despesa')}</small>
          {pixKey&&<div className="payment-pix"><small>Pix · {pixKey}</small><PixKeyCopy value={pixKey}/></div>}
        </div>
        <strong className="payment-amount">{money(payment.amount)}</strong>
        {payment.paidAt?<span className="payment-state"><CheckCircle2 size={15}/>Pago</span>:<>
          <span className={'payment-state'+(late?' late':'')}>{late?'Vencido':'A pagar'}</span>
          <button className="payment-mark" onClick={()=>onPaid(payment)}>Registrar pagamento</button></>}
        <button className="icon-btn danger" onClick={()=>onDelete(payment)} aria-label="Excluir parcela"><Trash2 size={15}/></button>
      </article>;
    }):payments.length?<div className="planning-empty"><Filter size={22}/><strong>Nenhuma parcela encontrada</strong>
      <span>Altere os filtros para ver outros pagamentos.</span><button type="button" className="payment-filter-reset" onClick={clear}>Limpar filtros</button></div>:
      <div className="planning-empty"><CalendarClock size={22}/><strong>Nenhum vencimento cadastrado</strong><span>Agende as parcelas de contratos e despesas para visualizar o fluxo de caixa.</span></div>}</div>
    <button className="payment-add" onClick={onAdd}><Plus size={15}/>Agendar pagamento</button>
  </section>;
}
