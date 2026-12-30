import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, Circle, Filter, Pencil, Plus, Trash2, X } from 'lucide-react';

const emptyOption=()=>({name:'',amount:'',note:'',vendorId:''});
const money=value=>Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const formatDate=value=>new Date(String(value).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'});
const categoryKey=value=>String(value||'Geral').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')||'geral';

export function DecisionsPage({decisions=[],vendors=[],mutate,remove}){
  const [open,setOpen]=useState(false),[editing,setEditing]=useState(null);
  const [title,setTitle]=useState(''),[category,setCategory]=useState(''),[dueDate,setDueDate]=useState(''),[notes,setNotes]=useState('');
  const [options,setOptions]=useState(()=>[emptyOption(),emptyOption()]);
  const [chosen,setChosen]=useState(null),[saving,setSaving]=useState(false);
  const [statusFilter,setStatusFilter]=useState('all'),[categoryFilter,setCategoryFilter]=useState('');
  const categoryNames=new Map();
  for(const decision of decisions){
    const key=categoryKey(decision.category);
    if(!categoryNames.has(key))categoryNames.set(key,String(decision.category||'Geral').trim()||'Geral');
  }
  const categories=[...categoryNames.entries()].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
  const activeCategory=categoryNames.has(categoryFilter)?categoryFilter:'';
  const filtered=decisions.filter(decision=>
    (statusFilter==='all'||(statusFilter==='decided'?decision.chosenOption!=null:decision.chosenOption==null))&&
    (!activeCategory||categoryKey(decision.category)===activeCategory)
  );
  const clearFilters=()=>{setStatusFilter('all');setCategoryFilter('')};
  const start=decision=>{
    setEditing(decision?.id??null);
    setTitle(decision?.title||'');setCategory(decision?.category||'');setDueDate(decision?.dueDate?.slice(0,10)||'');setNotes(decision?.notes||'');
    setOptions(decision?.options?.length?decision.options.map(o=>({name:o.name||'',amount:o.amount??'',note:o.note||'',vendorId:o.vendorId||''})):[emptyOption(),emptyOption()]);
    setChosen(decision?.chosenOption==null?null:Number(decision.chosenOption));
    setOpen(true);
  };
  const update=(index,key,value)=>setOptions(old=>old.map((option,i)=>i===index?{...option,[key]:value}:option));
  const removeOption=index=>{
    setOptions(old=>old.filter((_,i)=>i!==index));
    setChosen(old=>old===null?null:old===index?null:old>index?old-1:old);
  };
  const save=async event=>{
    event.preventDefault();
    const clean=options.map((o,index)=>({...o,index,name:o.name.trim()})).filter(o=>o.name);
    if(clean.length<2)return;
    const selected=chosen===null?null:clean.findIndex(o=>o.index===chosen);
    const body={title:title.trim(),category:category.trim()||'Geral',dueDate:dueDate||null,notes,
      options:clean.map(({index,...o})=>({...o,amount:o.amount===''?null:Number(o.amount),vendorId:o.vendorId?Number(o.vendorId):null})),
      chosenOption:selected===-1?null:selected};
    setSaving(true);
    try{
      const ok=await mutate(editing===null?'/decisions':'/decisions/'+editing,editing===null?'POST':'PATCH',body);
      if(ok)setOpen(false);
    }finally{setSaving(false)}
  };
  return <>
    <div className="page-head"><div><p className="eyebrow">ESCOLHAS DO CASAMENTO</p><h1>Decisões em <em>andamento</em></h1><p>Compare alternativas, cotações e registre o que vocês escolheram.</p></div>
      <button className="primary" onClick={()=>start(null)}><Plus size={16}/>Nova decisão</button></div>
    {open&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setOpen(false)}}>
      <section className="modal planning-modal" role="dialog" aria-modal="true" aria-label={editing===null?'Nova decisão':'Editar decisão'}>
        <button className="modal-close" onClick={()=>setOpen(false)} disabled={saving} aria-label="Fechar"><X size={20}/></button>
        <p className="eyebrow">COMPARAR ALTERNATIVAS</p><h2>{editing===null?'Nova decisão':'Editar decisão'}</h2>
        <form onSubmit={save}>
          <label className="field"><span>O que vocês vão decidir?</span><input required value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: escolher o buffet"/></label>
          <div className="form-grid"><label className="field"><span>Categoria</span><input value={category} onChange={e=>setCategory(e.target.value)} placeholder="Recepção"/></label>
            <label className="field"><span>Decidir até</span><input type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label></div>
          <label className="field"><span>Observações</span><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows="2"/></label>
          <div className="decision-option-editor-head"><strong>Alternativas</strong><button type="button" onClick={()=>setOptions(old=>[...old,emptyOption()])} disabled={options.length>=8}><Plus size={14}/>Adicionar alternativa</button></div>
          {options.map((option,index)=><div className="decision-option-editor" key={index}><strong>{index+1}</strong><div>
            <input required={index<2} value={option.name} onChange={e=>update(index,'name',e.target.value)} placeholder={'Alternativa '+(index+1)}/>
            <div className="form-grid"><input type="number" min="0" step="0.01" value={option.amount} onChange={e=>update(index,'amount',e.target.value)} placeholder="Valor em R$"/>
              <select value={option.vendorId} onChange={e=>update(index,'vendorId',e.target.value)}><option value="">Sem fornecedor vinculado</option>{vendors.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
            <input value={option.note} onChange={e=>update(index,'note',e.target.value)} placeholder="Observação (opcional)"/>
            {chosen===index&&<small>Alternativa escolhida</small>}
          </div>{options.length>2&&<button type="button" className="icon-btn danger" onClick={()=>removeOption(index)} aria-label="Remover alternativa"><X size={16}/></button>}</div>)}
          <button className="primary" type="submit" disabled={saving||!title.trim()||options.filter(o=>o.name.trim()).length<2}>{saving?'Salvando…':'Salvar decisão'}</button>
        </form>
      </section>
    </div>}
    <section className="decision-filters" aria-label="Filtrar decisões">
      <div className="decision-filter-title"><Filter size={16}/><strong>Filtrar decisões</strong></div>
      <label><span>Situação</span><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
        <option value="all">Todas</option><option value="pending">Aguardando escolha</option><option value="decided">Decididas</option>
      </select></label>
      <label><span>Categoria</span><select value={activeCategory} onChange={e=>setCategoryFilter(e.target.value)}>
        <option value="">Todas as categorias</option>{categories.map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      {(statusFilter!=='all'||activeCategory)&&<button type="button" onClick={clearFilters}>Limpar filtros</button>}
      <small aria-live="polite">{filtered.length} de {decisions.length} {decisions.length===1?'decisão':'decisões'}</small>
    </section>
    <div className="decision-grid">{filtered.length?filtered.map(decision=><article className="decision-card" key={decision.id}>
      <header><div><span className="decision-category">{decision.category}</span><h2>{decision.title}</h2></div>
        {decision.dueDate&&<small><CalendarClock size={13}/>{formatDate(decision.dueDate)}</small>}</header>
      {decision.notes&&<p className="decision-notes">{decision.notes}</p>}
      <div className="decision-options">{(decision.options||[]).map((option,index)=>{
        const selected=decision.chosenOption!=null&&Number(decision.chosenOption)===index;
        const linked=option.vendorId?vendors.find(v=>Number(v.id)===Number(option.vendorId)):null;
        return <article className={'decision-option'+(selected?' chosen':'')} key={index}>
          <span className="decision-choice-icon">{selected?<CheckCircle2 size={18}/>:<Circle size={18}/>}</span>
          <div><strong>{option.name}</strong>{linked&&<small>{linked.name}</small>}{option.note&&<small>{option.note}</small>}</div>
          {option.amount!=null&&option.amount!==''&&<b>{money(option.amount)}</b>}
          <button className={selected?'decision-chosen':'decision-pick'} aria-pressed={selected} onClick={()=>mutate('/decisions/'+decision.id,'PATCH',{chosenOption:selected?null:index})}>{selected?'Escolhida':'Escolher'}</button>
        </article>;
      })}</div>
      <footer><span>{decision.chosenOption==null?'Aguardando escolha':'Decisão registrada'}</span>
        <div className="decision-actions"><button className="budget-edit decision-edit" onClick={()=>start(decision)}><Pencil size={14}/>Editar</button>
          <button className="decision-delete icon-btn danger" onClick={()=>remove('decisions',decision.id)} aria-label="Excluir decisão"><Trash2 size={15}/><span>Excluir</span></button></div></footer>
    </article>):decisions.length?<div className="planning-empty"><Filter size={22}/><strong>Nenhuma decisão encontrada</strong>
      <span>Altere a situação ou a categoria para ver outros resultados.</span><button type="button" className="decision-filter-reset" onClick={clearFilters}>Limpar filtros</button></div>:
      <div className="planning-empty"><CheckCircle2 size={22}/><strong>Sem decisões registradas</strong><span>Compare opções antes de fechar.</span>
      <button className="primary" onClick={()=>start(null)}><Plus size={15}/>Nova decisão</button></div>}</div>
  </>;
}
